import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';
import { AnalyzeIdeaInput, AnalyzeIdeaOutput } from './analyze-idea.dto';

export const AI_GENERATION_QUEUE = 'ai-generation';

@Injectable()
export class AnalyzeIdeaUseCase {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly aiQueue: Queue,
  ) {}

  async execute(input: AnalyzeIdeaInput): Promise<AnalyzeIdeaOutput> {
    // Roll back the idea if its generation record cannot be created.
    const { idea, generation } = await this.prisma.$transaction(async (tx) => {
      const idea = await tx.idea.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          rawDescription: input.rawDescription,
          status: 'ANALYZING',
        },
      });

      const generation = await tx.aIGeneration.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          userId: input.userId,
          workflow: 'idea-analyzer',
          workflowVersion: '1',
          provider: 'mock',
          model: 'mock-v1',
          promptVersion: 'v1',
          status: 'QUEUED',
          inputSnapshot: { rawDescription: input.rawDescription },
        },
      });

      return { idea, generation };
    });

    // Dispatch only after both records commit.
    await this.aiQueue.add('analyze-idea', {
      ideaId: idea.id,
      generationId: generation.id,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      rawDescription: input.rawDescription,
    });

    return {
      ideaId: idea.id,
      generationId: generation.id,
      status: 'QUEUED',
    };
  }
}
