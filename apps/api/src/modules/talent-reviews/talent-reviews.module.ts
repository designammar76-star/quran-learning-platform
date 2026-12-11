import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { TalentReviewsController } from './talent-reviews.controller';
import { TalentReviewsService } from './talent-reviews.service';
@Module({ imports: [DatabaseModule], controllers: [TalentReviewsController], providers: [TalentReviewsService] })
export class TalentReviewsModule {}
