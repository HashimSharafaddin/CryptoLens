import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { AnalysisSession } from './analysis-session.entity';

@Entity('analysis_results')
export class AnalysisResult {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  txid: string;

  @Column({ type: 'float' })
  riskScore: number;

  @Column({ type: 'varchar', length: 50 })
  prediction: 'licit' | 'illicit';

  @Column({ type: 'jsonb', nullable: true })
  aiDetails: Record<string, any>; // Stores the exact response from Python (model probabilities, features, mode)

  @Column({ type: 'varchar', length: 50, nullable: true })
  humanFeedback: 'verified_illicit' | 'false_positive' | 'pending'; // For Manual Override (Human-in-the-loop)

  @ManyToOne(() => AnalysisSession, (session) => session.results, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: AnalysisSession;

  @CreateDateColumn()
  createdAt: Date;
}
