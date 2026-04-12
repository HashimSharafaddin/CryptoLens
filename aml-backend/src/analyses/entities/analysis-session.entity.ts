import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/user.entity';
import { AnalysisResult } from './analysis-result.entity';

@Entity('analysis_sessions')
export class AnalysisSession {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 50 })
  scanType: 'single' | 'batch';

  @Column({ type: 'varchar', length: 255 })
  targetId: string; // The TXID or FileName

  @Column({ type: 'varchar', length: 50, default: 'completed' })
  status: string;

  @ManyToOne(() => User, (user) => user.analysisSessions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @OneToMany(() => AnalysisResult, (result) => result.session, {
    cascade: true,
  })
  results: AnalysisResult[];

  @CreateDateColumn()
  createdAt: Date;
}
