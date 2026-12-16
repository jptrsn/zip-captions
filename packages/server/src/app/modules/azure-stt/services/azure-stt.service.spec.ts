import { model } from 'mongoose';
import { InMemoryCollection } from '../../../../../test/in-memory-model';
import { changeCreditBalance } from '../../user/credit-balance';
import { Expenditure, ExpenditureSchema } from '../../user/models/expenditure.model';
import { User, UserSchema } from '../../user/models/user.model';
import { AzureSttService } from './azure-stt.service';

describe('AzureSttService completeExpenditure', () => {
  const UserModel = model<User>('AzureSttSpecUser', UserSchema);
  const ExpenditureModel = model<Expenditure>('AzureSttSpecExpenditure', ExpenditureSchema);
  const start = new Date('2026-02-01T00:00:00Z');
  const tenMinutesLater = start.getTime() + 600 * 1000;
  let users: InMemoryCollection;
  let expenditures: InMemoryCollection;
  let service: AzureSttService;

  const balance = () => users.docs[0]['creditBalance'];
  /** Runs `change` just before the next write to a balance, as a request handled at the same time would */
  const beforeNextBalanceWrite = (change: () => void) => {
    const updateOne = UserModel.updateOne as unknown as jest.Mock;
    const real = updateOne.getMockImplementation() as (...args: unknown[]) => unknown;
    updateOne.mockImplementationOnce((...args: unknown[]) => { change(); return real(...args); });
  };

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    users = new InMemoryCollection(UserModel);
    expenditures = new InMemoryCollection(ExpenditureModel);
    service = new AzureSttService({} as never, ExpenditureModel as never, UserModel as never);
    expenditures.add({ userId: 'u1', sessionId: 's1', serviceName: 'Azure-STT', createdAt: start });
  });

  afterEach(() => jest.restoreAllMocks());

  it('charges one credit per second and records it on the session', async () => {
    users.add({ id: 'u1', primaryEmail: 'a@b.c', creditBalance: 1000 });
    await expect(service.completeExpenditure('u1', 's1', tenMinutesLater)).resolves.toEqual({ userId: 'u1', creditBalance: 400 });
    expect(balance()).toBe(400);
    expect(expenditures.docs[0]).toMatchObject({ creditsUsed: 600 });
  });

  it('does not go below zero', async () => {
    users.add({ id: 'u1', primaryEmail: 'a@b.c', creditBalance: 100 });
    await service.completeExpenditure('u1', 's1', tenMinutesLater);
    expect(balance()).toBe(0);
  });

  it('keeps a top-up made while the session is being charged', async () => {
    users.add({ id: 'u1', primaryEmail: 'a@b.c', creditBalance: 1000 });
    beforeNextBalanceWrite(() => { users.docs[0]['creditBalance'] = 180000; });
    await expect(service.completeExpenditure('u1', 's1', tenMinutesLater)).resolves.toEqual({ userId: 'u1', creditBalance: 179400 });
    expect(balance()).toBe(179400);
  });

  it('fails when the user does not exist', async () => {
    await expect(service.completeExpenditure('u1', 's1', tenMinutesLater)).rejects.toThrow('User not found');
  });

  describe('changeCreditBalance', () => {
    it('resolves to null when there is no such user', async () => {
      await expect(changeCreditBalance(UserModel, 'nope', () => 5)).resolves.toBeNull();
    });

    it('gives up, leaving the balance alone, when it changes on every attempt', async () => {
      users.add({ id: 'u1', primaryEmail: 'a@b.c', creditBalance: 1 });
      const updateOne = jest.spyOn(UserModel, 'updateOne').mockResolvedValue({ matchedCount: 0 } as never);
      await expect(changeCreditBalance(UserModel, 'u1', (n) => n + 1)).rejects.toThrow(/kept changing/);
      expect(updateOne).toHaveBeenCalledTimes(5);
      expect(balance()).toBe(1);
    });
  });
});
