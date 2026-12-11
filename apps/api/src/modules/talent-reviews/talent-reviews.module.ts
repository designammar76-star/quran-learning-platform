import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AdminTalentReviewsController } from './admin-talent-reviews.controller';
import { TeacherTalentReviewsController } from './teacher-talent-reviews.controller';
import { TalentReviewsController } from './talent-reviews.controller';
import { TalentReviewsService } from './talent-reviews.service';

@Module({
  imports: [DatabaseModule],
  controllers: [TalentReviewsController, AdminTalentReviewsController, TeacherTalentReviewsController],
  providers: [TalentReviewsService],
})
export class TalentReviewsModule {}
