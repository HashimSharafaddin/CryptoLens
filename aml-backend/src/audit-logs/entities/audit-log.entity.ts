import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../users/user.entity';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  action: string; // e.g., 'LOGIN', 'EXPORT_SAR', 'MANUAL_OVERRIDE'

  @Column({ type: 'varchar', length: 255 })
  details: string; // Descriptive details of the action

  @Column({ type: 'varchar', length: 50, nullable: true })
  ipAddress: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn()
  createdAt: Date;
}
