import { AnalyzeIdeaUseCase } from '../src/modules/ideas/application/analyze-idea.use-case';

describe('AnalyzeIdeaUseCase', () => {
  it('does not dispatch when the database transaction fails at commit', async () => {
    const failure = new Error('transaction aborted');
    const tx = {
      idea: { create: jest.fn().mockResolvedValue({ id: 'idea' }) },
      aIGeneration: { create: jest.fn().mockResolvedValue({ id: 'generation' }) },
    };
    const prisma = {
      $transaction: async (work: (client: typeof tx) => Promise<unknown>) => {
        await work(tx);
        throw failure;
      },
    };
    const queue = { add: jest.fn() };
    type Dependencies = ConstructorParameters<typeof AnalyzeIdeaUseCase>;
    const service = new AnalyzeIdeaUseCase(
      prisma as unknown as Dependencies[0],
      queue as unknown as Dependencies[1],
    );
    await expect(service.execute({
      workspaceId: 'workspace',
      projectId: 'project',
      rawDescription: 'Draft',
    })).rejects.toBe(failure);
    expect(tx.idea.create).toHaveBeenCalledTimes(1);
    expect(tx.aIGeneration.create).toHaveBeenCalledTimes(1);
    expect(queue.add).not.toHaveBeenCalled();
  });
});
