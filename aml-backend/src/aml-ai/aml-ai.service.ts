import {
  BadGatewayException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AnalyzeTransactionDto } from './dto/analyze-transaction.dto';

@Injectable()
export class AmlAiService {
  /**
   * Base URL of the Python aml-ai-service (FastAPI), no trailing slash.
   * Example: http://127.0.0.1:8000
   */
  private baseUrl(): string {
    const raw =
      process.env.AI_SERVICE_URL ??
      process.env.AML_AI_SERVICE_URL ??
      'http://127.0.0.1:8000';
    return raw.replace(/\/+$/, '');
  }

  async analyzeTransaction(dto: AnalyzeTransactionDto): Promise<unknown> {
    const url = `${this.baseUrl()}/analyze-transaction`;

    const body = {
      txid: dto.txid.trim(),
      threshold: dto.threshold ?? 'std',
    };

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        `AML AI service unreachable at ${url}. ${msg}`,
      );
    }

    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      throw new BadGatewayException({
        message: 'AML AI service returned non-JSON',
        status: res.status,
        body: text.slice(0, 2000),
      });
    }

    if (!res.ok) {
      const detail =
        typeof data === 'object' &&
        data !== null &&
        'detail' in data &&
        (typeof (data as { detail: unknown }).detail === 'string' ||
          typeof (data as { detail: unknown }).detail === 'object')
          ? (data as { detail: unknown }).detail
          : data;
      throw new HttpException(
        typeof detail === 'string' ? detail : JSON.stringify(detail),
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );
    }

    return data;
  }

  async analyzeTransactionsFile(
    file: { buffer: Buffer; originalname: string; mimetype: string },
    threshold: 'std' | 'adj',
  ): Promise<unknown> {
    const url = `${this.baseUrl()}/analyze-transactions-file`;
    const form = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype });
    form.append('file', blob, file.originalname);
    form.append('threshold', threshold);

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        body: form,
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        `AML AI service unreachable at ${url}. ${msg}`,
      );
    }

    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      throw new BadGatewayException({
        message: 'AML AI service returned non-JSON',
        status: res.status,
        body: text.slice(0, 2000),
      });
    }

    if (!res.ok) {
      const detail =
        typeof data === 'object' &&
        data !== null &&
        'detail' in data &&
        (typeof (data as { detail: unknown }).detail === 'string' ||
          typeof (data as { detail: unknown }).detail === 'object')
          ? (data as { detail: unknown }).detail
          : data;
      throw new HttpException(
        typeof detail === 'string' ? detail : JSON.stringify(detail),
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );
    }

    return data;
  }

  async health(): Promise<unknown> {
    const url = `${this.baseUrl()}/health`;
    try {
      const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
      const text = await res.text();
      try {
        return text ? JSON.parse(text) : {};
      } catch {
        return { status: res.status, raw: text.slice(0, 500) };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        `AML AI service unreachable at ${url}. ${msg}`,
      );
    }
  }
}
