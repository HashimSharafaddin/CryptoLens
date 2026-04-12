import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
  ) {}

  async create(action: string, details: string, userId: number, ipAddress?: string): Promise<AuditLog> {
    const log = this.auditLogRepo.create({
      action,
      details,
      user: { id: userId },
      ipAddress,
    });
    return this.auditLogRepo.save(log);
  }

  async findAll(): Promise<AuditLog[]> {
    return this.auditLogRepo.find({
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number): Promise<AuditLog> {
    const log = await this.auditLogRepo.findOne({ where: { id }, relations: ['user'] });
    if (!log) throw new NotFoundException(`AuditLog #${id} not found`);
    return log;
  }
}
