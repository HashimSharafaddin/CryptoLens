import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../users/user.entity';

@Entity('known_wallets')
export class Watchlist {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, unique: true })
  address: string; // BTC Wallet Address or TXID

  @Column({ type: 'varchar', length: 100 })
  entityType: 'wallet' | 'transaction';

  @Column({ type: 'varchar', length: 50 })
  status: 'blacklisted' | 'whitelisted';

  @Column({ type: 'text', nullable: true })
  reason: string; // Why it is blacklisted (e.g. OFAC sanction)

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'int', nullable: true })
  userId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user: User;
}
