import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ScanTxidDto {
  @IsString()
  @IsNotEmpty()
  txid: string;

  @IsOptional()
  @IsIn(['std', 'adj'])
  threshold?: 'std' | 'adj';
}
