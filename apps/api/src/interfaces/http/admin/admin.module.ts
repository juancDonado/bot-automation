import { Module } from '@nestjs/common';
import { CoreModule } from '../../../infrastructure/core/core.module';
import { AdminApiKeyGuard } from './admin-api-key.guard';
import { HumanAgentController } from './human-agent.controller';

@Module({
  imports: [CoreModule],
  controllers: [HumanAgentController],
  providers: [AdminApiKeyGuard],
})
export class AdminModule {}
