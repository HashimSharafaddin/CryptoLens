import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AmlAiService } from '../aml-ai/aml-ai.service';
import { AnalysisSession } from './entities/analysis-session.entity';
import { AnalysisResult } from './entities/analysis-result.entity';
import { ScanTxidDto } from './dto/scan-txid.dto';
import type { AnalysisResultDto } from './dto/analysis-result.dto';
import type { BatchTransactionsUploadResultDto } from './dto/batch-transactions-upload-result.dto';
import type { UploadedMemoryFile } from './types/uploaded-file.type';

@Injectable()
export class AnalysesService {
  constructor(
    private readonly amlAi: AmlAiService,
    @InjectRepository(AnalysisSession)
    private sessionRepo: Repository<AnalysisSession>,
    @InjectRepository(AnalysisResult)
    private resultRepo: Repository<AnalysisResult>,
  ) {}

  /**
   * Single TXID scan — proxies to Python, saves to DB, then maps to the shape expected by the Angular app.
   */
  async scanTxid(dto: ScanTxidDto, userId: number): Promise<AnalysisResultDto> {
    const raw = (await this.amlAi.analyzeTransaction({
      txid: dto.txid,
      threshold: dto.threshold ?? 'std',
    })) as Record<string, unknown>;

    const mapped = this.mapSingleToAnalysisResult(dto.txid.trim(), raw);
    const txidToSave = mapped.mainResult.transactionHash;

    // --- PREVENT DUPLICATES ---
    // Look for any existing session for this user that contains the same TXID as a result
    const existingResult = await this.resultRepo.findOne({
      where: {
        txid: txidToSave,
        session: { user: { id: userId } },
      },
      relations: ['session'],
    });

    if (existingResult) {
      // Delete the old session (cascades to results) to prevent history duplicates
      await this.sessionRepo.delete(existingResult.session.id);
    }
    // ---------------------------

    // Save to Database
    const session = this.sessionRepo.create({
      scanType: 'single',
      targetId: dto.txid.trim(),
      user: { id: userId },
    });
    const savedSession = await this.sessionRepo.save(session);

    await this.resultRepo.save({
      txid: txidToSave,
      riskScore: mapped.mainResult.riskScore,
      prediction: mapped.mainResult.prediction,
      aiDetails: raw,
      session: savedSession,
    });

    mapped.analysisId = savedSession.id;

    return mapped;
  }

  async uploadTransactionsFile(
    file: UploadedMemoryFile,
    threshold: 'std' | 'adj',
    userId: number,
  ): Promise<BatchTransactionsUploadResultDto> {
    const raw = (await this.amlAi.analyzeTransactionsFile(
      {
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype || 'application/octet-stream',
      },
      threshold,
    )) as BatchTransactionsUploadResultDto;

    // Save batch to database
    const session = this.sessionRepo.create({
      scanType: 'batch',
      targetId: file.originalname,
      user: { id: userId },
    });
    const savedSession = await this.sessionRepo.save(session);

    if (raw.results && raw.results.length > 0) {
      // --- PREVENT DUPLICATES ---
      const incomingTxids = raw.results.map((r) => String(r.txid));
      
      // Find existing results for these TXIDs under this user
      const existingResults = await this.resultRepo.find({
        where: {
          txid: In(incomingTxids),
          session: { user: { id: userId } },
        },
        relations: ['session'],
      });

      if (existingResults.length > 0) {
        const oldSessionIds = [...new Set(existingResults.map(er => er.session.id))];
        await this.sessionRepo.delete(oldSessionIds);
      }
      // ---------------------------

      const resultsToSave = raw.results.map((r) => {
        const predRaw = String(
          r.classification?.['prediction'] ?? 'LICIT',
        ).toUpperCase();
        return this.resultRepo.create({
          txid: String(r.txid),
          riskScore: r.risk_score,
          prediction: predRaw === 'ILLICIT' ? 'illicit' : 'licit',
          aiDetails: r.classification,
          session: savedSession,
        });
      });
      await this.resultRepo.save(resultsToSave);
    }


    return raw;
  }

  async getHistory(userId: number, page: number, pageSize: number) {
    // Return per-result rows matching frontend AnalysisHistoryItemDto shape
    const qb = this.resultRepo
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.session', 's')
      .where('s.user_id = :userId', { userId })
      .orderBy('r.createdAt', 'DESC');

    const total = await qb.getCount();

    const results = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getMany();

    const items = results.map((r) => ({
      analysisId: r.id,
      txid: r.txid,
      status: r.session?.status ?? 'completed',
      createdAt: r.createdAt.toISOString(),
      prediction: r.prediction,
      riskScore: r.riskScore,
    }));

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  private mapSingleToAnalysisResult(txid: string, raw: Record<string, unknown>): AnalysisResultDto {
    const classification = raw['classification'] as Record<string, unknown> | undefined;
    const risk =
      typeof raw['risk_score'] === 'number'
        ? raw['risk_score']
        : typeof classification?.['ensemble_probability'] === 'number'
          ? (classification['ensemble_probability'] as number)
          : 0;

    const predRaw = String(classification?.['prediction'] ?? '').toUpperCase();
    const prediction: 'licit' | 'illicit' =
      predRaw === 'ILLICIT' ? 'illicit' : 'licit';

    const hash =
      typeof classification?.['txid'] === 'string'
        ? (classification['txid'] as string)
        : typeof classification?.['txid'] === 'number'
          ? String(classification['txid'])
          : txid;

    const row = {
      transactionHash: hash,
      prediction,
      riskScore: risk,
      isTargetTx: true,
    };

    // Extract rich AI details for frontend visualizations
    const modelProbs = classification?.['model_probabilities'] as Record<string, number> | undefined;
    const confidence = classification?.['confidence'] as string | undefined;
    const mode = classification?.['mode'] as string | undefined;
    const thresholdValue = classification?.['threshold_value'] as number | undefined;

    return {
      analysisId: 0,
      txid: hash,
      status: 'completed',
      createdAt: new Date().toISOString(),
      inferenceTimeMs: null,
      results: [row],
      mainResult: row,
      aiClassification: {
        modelProbabilities: modelProbs ?? {},
        confidence: confidence ?? undefined,
        mode: mode ?? undefined,
        thresholdValue: thresholdValue ?? undefined,
        explainability: classification?.['explainability'] as any,
        graph_data: classification?.['graph_data'] as any,
      },
    };
  }
}
