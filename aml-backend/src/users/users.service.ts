import { Injectable } from '@nestjs/common';
import { ConflictJsonException } from '../common/exceptions/conflict.exception';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';
import { AnalysisSession } from '../analyses/entities/analysis-session.entity';
import { AnalysisResult } from '../analyses/entities/analysis-result.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(AnalysisSession)
    private readonly sessionRepo: Repository<AnalysisSession>,
    @InjectRepository(AnalysisResult)
    private readonly resultRepo: Repository<AnalysisResult>,
  ) { }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email } });
  }

  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async create(name: string, email: string, password: string): Promise<User> {
    const existing = await this.findByEmail(email);
    if (existing) {
      throw new ConflictJsonException('User with this email already exists');
    }
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    const user = this.userRepository.create({
      name,
      email,
      password: hashedPassword,
    });
    return this.userRepository.save(user);
  }

  async validatePassword(user: User, plainPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, user.password);
  }

  async updatePassword(userId: number, newPassword: string): Promise<void> {
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);
    await this.userRepository.update(userId, { password: hashedPassword });
  }

  /**
   * Compute real dashboard statistics from the database for the given user.
   */
  async getDashboardStats(userId: number) {
    // ── 1. Pending Alerts: illicit results that haven't been reviewed ──
    const pendingAlerts = await this.resultRepo
      .createQueryBuilder('r')
      .innerJoin('r.session', 's')
      .where('s.user_id = :userId', { userId })
      .andWhere('r.prediction = :pred', { pred: 'illicit' })
      .andWhere(
        "(r.humanFeedback IS NULL OR r.humanFeedback = 'pending')",
      )
      .getCount();

    // ── 2. Scanned Today Split: single vs batch sessions since midnight ──
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const scannedSingleToday = await this.resultRepo
      .createQueryBuilder('r')
      .innerJoin('r.session', 's')
      .where('s.user_id = :userId', { userId })
      // .andWhere('r.createdAt >= :todayStart', { todayStart })
      .andWhere('s.scanType = :st', { st: 'single' })
      .getCount();

    const scannedBatchToday = await this.resultRepo
      .createQueryBuilder('r')
      .innerJoin('r.session', 's')
      .where('s.user_id = :userId', { userId })
      // .andWhere('r.createdAt >= :todayStart', { todayStart })
      .andWhere('s.scanType = :st', { st: 'batch' })
      .getCount();

    // ── 3. System Confidence: average (1 - riskScore) * 100 ──
    const confidenceResult = await this.resultRepo
      .createQueryBuilder('r')
      .innerJoin('r.session', 's')
      .where('s.user_id = :userId', { userId })
      .select('AVG(1 - r.riskScore) * 100', 'confidence')
      .getRawOne();

    const systemConfidence = confidenceResult?.confidence
      ? Math.round(parseFloat(confidenceResult.confidence) * 10) / 10
      : 0;

    // ── 4. Chart Data: daily licit/illicit counts for last 7 days ──
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const dailyRows: { day: string; prediction: string; cnt: string }[] =
      await this.resultRepo
        .createQueryBuilder('r')
        .innerJoin('r.session', 's')
        .where('s.user_id = :userId', { userId })
        .andWhere('r.createdAt >= :since', { since: sevenDaysAgo })
        .select("TO_CHAR(r.createdAt, 'YYYY-MM-DD')", 'day')
        .addSelect('r.prediction', 'prediction')
        .addSelect('COUNT(*)', 'cnt')
        .groupBy("TO_CHAR(r.createdAt, 'YYYY-MM-DD')")
        .addGroupBy('r.prediction')
        .orderBy('day', 'ASC')
        .getRawMany();

    // Build a map of date → { licit, illicit }
    const chartMap = new Map<string, { licit: number; illicit: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10); // YYYY-MM-DD
      chartMap.set(key, { licit: 0, illicit: 0 });
    }
    for (const row of dailyRows) {
      const entry = chartMap.get(row.day);
      if (entry) {
        if (row.prediction === 'illicit') {
          entry.illicit = parseInt(row.cnt, 10);
        } else {
          entry.licit = parseInt(row.cnt, 10);
        }
      }
    }
    const chartData = Array.from(chartMap.entries()).map(([dateStr, counts]) => {
      const d = new Date(dateStr + 'T00:00:00');
      return { date: dayNames[d.getDay()], ...counts };
    });

    // ── 5. Recent History: last 5 analysis results for this user ──
    const recentResults = await this.resultRepo
      .createQueryBuilder('r')
      .innerJoin('r.session', 's')
      .where('s.user_id = :userId', { userId })
      .orderBy('r.createdAt', 'DESC')
      .limit(5)
      .getMany();

    const recentHistory = recentResults.map((r) => ({
      txid: r.txid,
      prediction: r.prediction,
      date: r.createdAt.toISOString(),
    }));

    return {
      pendingAlerts,
      scannedSingleToday,
      scannedBatchToday,
      systemConfidence,
      chartData,
      recentHistory,
    };
  }
}

