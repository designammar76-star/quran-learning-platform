import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

interface SurahRow {
  number: number;
  arabic_name: string;
  verse_count: number;
  source_version: string;
}

@Injectable()
export class QuranService {
  constructor(private readonly database: DatabaseService) {}

  async listSurahs(subject: string) {
    const rows = await this.database.query<SurahRow>(
      'SELECT number, arabic_name, verse_count, source_version FROM quran_surahs ORDER BY number ASC',
      [],
      subject,
    );
    return {
      surahs: rows.map(row => ({
        number: row.number,
        arabicName: row.arabic_name,
        verseCount: row.verse_count,
        sourceVersion: row.source_version,
      })),
    };
  }
}
