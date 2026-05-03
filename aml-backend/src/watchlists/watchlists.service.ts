import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Watchlist } from './entities/watchlist.entity';

@Injectable()
export class WatchlistsService {
  constructor(@InjectRepository(Watchlist) private readonly watchlistRepo: Repository<Watchlist>) {

  }

  async create(userId: number, createDto: Partial<Watchlist>): Promise<Watchlist> {
    const item = this.watchlistRepo.create({ ...createDto, userId });
    return this.watchlistRepo.save(item);
  }

  async findAll(userId: number): Promise<Watchlist[]> {
    return this.watchlistRepo.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  async findOne(userId: number, id: number): Promise<Watchlist> {
    const item = await this.watchlistRepo.findOne({ where: { id, userId } });
    if (!item) throw new NotFoundException(`Watchlist item #${id} not found`);
    return item;
  }

  async update(userId: number, id: number, updateDto: Partial<Watchlist>): Promise<Watchlist> {
    const item = await this.findOne(userId, id);
    Object.assign(item, updateDto);
    return this.watchlistRepo.save(item);
  }

  async remove(userId: number, id: number): Promise<void> {
    const item = await this.findOne(userId, id);
    await this.watchlistRepo.remove(item);
  }
}
