import { Module } from '@nestjs/common';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { ClassroomsModule } from './modules/classrooms/classrooms.module';
import { QuranModule } from './modules/quran/quran.module';
import { JourneyModule } from './modules/journey/journey.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { AssessmentsModule } from './modules/assessments/assessments.module';
import { SafetyModule } from './modules/safety/safety.module';
import { AdminModule } from './modules/admin/admin.module';
import { TalentReviewsModule } from './modules/talent-reviews/talent-reviews.module';
import { AudioStorageModule } from './modules/audio/audio-storage.module';
@Module({ imports: [HealthModule, AuthModule, UsersModule, OnboardingModule, ClassroomsModule, QuranModule, JourneyModule, MessagingModule, TasksModule, AssessmentsModule, SafetyModule, AdminModule, TalentReviewsModule, AudioStorageModule] })
export class AppModule {}
