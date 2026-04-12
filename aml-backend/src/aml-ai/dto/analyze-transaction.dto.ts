import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AnalyzeTransactionDto {
  @IsString()
  @IsNotEmpty()
  txid: string;

  @IsOptional()
  @IsIn(['std', 'adj'])
  threshold?: 'std' | 'adj';
}
