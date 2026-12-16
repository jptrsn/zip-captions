import { BadRequestException, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import { model } from 'mongoose';
import { AppService } from './app.service';
import { Supporter, SupporterSchema } from './models/supporter.model';
import { CreditAdd, CreditAddSchema } from './modules/user/models/credit-add.model';
import { User, UserSchema } from './modules/user/models/user.model';
import { InMemoryCollection } from '../../test/in-memory-model';

type Payload = Parameters<AppService['upsertMember']>[0];

const patreonUser = { type: 'user', id: 'pu1', attributes: { email: 'patron@example.com', full_name: 'Pat Ron' } };
const tiers = { data: [{ id: 't1', type: 'tier' }] };

const member = (attributes: Record<string, unknown> = {}, relationships: Record<string, unknown> = { currently_entitled_tiers: tiers }, included: unknown[] = [patreonUser]): Payload =>
  ({ data: { type: 'member', attributes, relationships }, included }) as unknown as Payload;

describe('AppService', () => {
  const SupporterModel = model<Supporter>('AppServiceSpecSupporter', SupporterSchema);
  const UserModel = model<User>('AppServiceSpecUser', UserSchema);
  const CreditModel = model<CreditAdd>('AppServiceSpecCredit', CreditAddSchema);
  let service: AppService;
  let supporters: InMemoryCollection;
  let users: InMemoryCollection;
  let credits: InMemoryCollection;
  let warn: jest.SpyInstance;

  const env = { ...process.env };

  beforeEach(() => {
    supporters = new InMemoryCollection(SupporterModel);
    users = new InMemoryCollection(UserModel);
    credits = new InMemoryCollection(CreditModel);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    service = new AppService(SupporterModel as never, UserModel as never, CreditModel as never);
    process.env['PATREON_TOKEN_BALANCE_CAP'] = '180000';
    process.env['SESSION_SECRET'] = 'secret';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...env };
  });

  describe('upsertMember', () => {
    it('rejects a payload that is not a member', async () => {
      const payload = { data: { type: 'pledge' }, included: [] } as unknown as Payload;
      await expect(service.upsertMember(payload)).rejects.toThrow(BadRequestException);
    });

    it('records a paying member from the Patreon user, with the tiers as text', async () => {
      const supporter = await service.upsertMember(member({ is_follower: false, will_pay_amount_cents: 500, lifetime_support_cents: 1500, email: 'other@example.com', full_name: 'Other' }));
      expect(supporter).toMatchObject({ id: 'pu1', status: 'member', email: 'patron@example.com', displayName: 'Pat Ron', amountCents: 500, totalContribution: 1500 });
      expect(supporter.tiers).toBe(JSON.stringify(tiers.data));
    });

    it('records a free follower as a follower', async () => {
      const supporter = await service.upsertMember(member({ is_follower: true, will_pay_amount_cents: 0 }));
      expect(supporter.status).toBe('follower');
    });

    it('takes the name and email from the member when the user object has none', async () => {
      const bare = { type: 'user', id: 'pu1', attributes: {} };
      const supporter = await service.upsertMember(member({ email: 'm@example.com', full_name: 'Mem Ber' }, {}, [bare]));
      expect(supporter).toMatchObject({ email: 'm@example.com', displayName: 'Mem Ber' });
      expect(supporter.tiers).toBeUndefined();
    });

    it('rejects a member whose Patreon user is missing', async () => {
      await expect(service.upsertMember(member({ email: 'm@example.com', full_name: 'Mem Ber' }, {}, []))).rejects.toThrow(BadRequestException);
    });

    it('records a member who hides their name', async () => {
      const hidden = { ...patreonUser, attributes: { email: 'patron@example.com', full_name: '' } };
      const supporter = await service.upsertMember(member({ will_pay_amount_cents: 500, full_name: '' }, {}, [hidden]));
      expect(supporter).toMatchObject({ id: 'pu1', amountCents: 500 });
    });

    it('takes the amount from the v1 field when there is no v2 one, and keeps the stored amount when there is neither', async () => {
      await service.upsertMember(member({ pledge_amount_cents: 300 }));
      expect(supporters.docs[0]).toMatchObject({ amountCents: 300 });
      await service.upsertMember(member({}));
      expect(supporters.docs).toHaveLength(1);
      expect(supporters.docs[0]).toMatchObject({ amountCents: 300 });
    });

    it.each(['upsertMember', 'createPledge', 'updatePledge'] as const)('%s brings back a supporter who was marked deleted', async (method) => {
      supporters.add({ id: 'pu1', email: 'patron@example.com', status: 'deleted', deletedAt: new Date() });
      await service[method](member({ last_charge_status: 'Paid', patron_status: 'active_patron' }));
      expect(supporters.docs).toHaveLength(1);
      expect(await service.findSupporter({ email: 'patron@example.com', deletedAt: null })).not.toBeNull();
    });
  });

  describe('markMemberDeleted', () => {
    it('marks the supporter deleted and drops the tiers when the member has none', async () => {
      supporters.add({ id: 'pu1', email: 'patron@example.com', status: 'member', tiers: '[1]' });
      const supporter = await service.markMemberDeleted(member({ will_pay_amount_cents: 0 }, {}));
      expect(supporter.status).toBe('deleted');
      expect(supporter.deletedAt).toBeInstanceOf(Date);
      expect(supporter.tiers).toBeUndefined();
    });

    it('rejects a payload that is not a member', async () => {
      await expect(service.markMemberDeleted({ data: { type: 'x' }, included: [] } as unknown as Payload)).rejects.toThrow(BadRequestException);
    });
  });

  describe('createPledge', () => {
    it('records a pledge, which is not yet a payment', async () => {
      const supporter = await service.createPledge(member({ amount_cents: 700 }));
      expect(supporter).toMatchObject({ status: 'pledge', email: 'patron@example.com', amountCents: 700 });
    });

    it('needs the Patreon user\'s email', async () => {
      await expect(service.createPledge(member({}, {}, [{ type: 'user', id: 'x', attributes: {} }]))).rejects.toThrow('No user info found');
    });
  });

  describe('updatePledge', () => {
    const paid = (extra: Record<string, unknown> = {}) => member({
      last_charge_status: 'Paid', patron_status: 'active_patron', pledge_amount_cents: 500,
      campaign_pledge_amount_cents: 500, lifetime_support_cents: 1500, pledge_relationship_start: '2026-01-01T00:00:00Z', ...extra,
    });

    it('records the patron status after a successful charge, with the start date', async () => {
      const supporter = await service.updatePledge(paid());
      expect(supporter).toMatchObject({ status: 'active_patron', amountCents: 500 });
      expect(supporter.startDate).toEqual(new Date('2026-01-01T00:00:00Z'));
    });

    it('marks a supporter whose charge failed as lapsed', async () => {
      const supporter = await service.updatePledge(paid({ last_charge_status: 'Declined' }));
      expect(supporter.status).toBe('lapsed');
    });

    it('takes the amount from the API v2 field when there is no v1 one', async () => {
      const supporter = await service.updatePledge(paid({ pledge_amount_cents: undefined, will_pay_amount_cents: 300 }));
      expect(supporter.amountCents).toBe(300);
    });
  });

  describe('credit for a charge', () => {
    // The fields of an API v2 member, per Patreon's documentation (not taken from a real delivery)
    const charged = (extra: Record<string, unknown> = {}) => member({
      last_charge_status: 'Paid', patron_status: 'active_patron', last_charge_date: '2026-02-01T00:00:00Z',
      will_pay_amount_cents: 500, currently_entitled_amount_cents: 500, lifetime_support_cents: 1500, is_follower: false, ...extra,
    });
    const account = (creditBalance?: number) => users.add({ id: 'u1', primaryEmail: 'patron@example.com', creditBalance });
    const balance = () => users.docs[0]['creditBalance'];

    it.each(['upsertMember', 'createPledge', 'updatePledge'] as const)('%s tops a paying patron up to the cap and records the addition', async (method) => {
      account(1000);
      await service[method](charged());
      expect(balance()).toBe(180000);
      expect(credits.docs).toHaveLength(1);
      expect(credits.docs[0]).toMatchObject({ userId: 'u1', provider: 'Monthly Patreon support', creditsAdded: 179000 });
      expect(supporters.docs[0]).toMatchObject({ lastCreditedChargeDate: new Date('2026-02-01T00:00:00Z') });
    });

    it('treats a user with no balance as having none', async () => {
      account();
      await service.upsertMember(charged());
      expect(balance()).toBe(180000);
      expect(credits.docs[0]).toMatchObject({ creditsAdded: 180000 });
    });

    it('credits a charge once, however many events report it, and then credits the next one', async () => {
      account(0);
      await service.upsertMember(charged());
      users.docs[0]['creditBalance'] = 500;
      await service.upsertMember(charged());
      await service.updatePledge(charged());
      await service.upsertMember(charged({ last_charge_date: '2026-01-01T00:00:00Z' }));
      expect(balance()).toBe(500);
      await service.upsertMember(charged({ last_charge_date: '2026-03-01T00:00:00Z' }));
      expect(balance()).toBe(180000);
      expect(credits.docs).toHaveLength(2);
    });

    it('records one addition when two events for a charge arrive together', async () => {
      account(1000);
      supporters.add({ id: 'pu1', email: 'patron@example.com', status: 'member' });
      await Promise.all([service.upsertMember(charged()), service.updatePledge(charged())]);
      expect(balance()).toBe(180000);
      expect(credits.docs).toHaveLength(1);
    });

    it.each([180000, 250000])('leaves a balance of %d alone, but counts the charge, so spending does not refill before the next one', async (current) => {
      account(current);
      await service.upsertMember(charged());
      expect(balance()).toBe(current);
      expect(credits.docs).toHaveLength(0);
      expect(supporters.docs[0]).toMatchObject({ lastCreditedChargeDate: new Date('2026-02-01T00:00:00Z') });
    });

    it('credits a patron whose email still has another patron\'s record, whatever that one was credited for', async () => {
      account(0);
      supporters.add({ id: 'pu0', email: 'patron@example.com', status: 'member', lastCreditedChargeDate: new Date('2026-02-15T00:00:00Z') });
      await service.upsertMember(charged());
      expect(balance()).toBe(180000);
      expect(supporters.docs[0]).toMatchObject({ id: 'pu1', lastCreditedChargeDate: new Date('2026-02-01T00:00:00Z') });
    });

    it('credits a patron who hides their name', async () => {
      account(0);
      const hidden = { ...patreonUser, attributes: { email: 'patron@example.com', full_name: '' } };
      await service.upsertMember({ ...charged(), included: [hidden] } as unknown as Payload);
      expect(balance()).toBe(180000);
    });

    it('can be repeated after a failure to record the charge', async () => {
      account(1000);
      supporters.add({ id: 'pu1', email: 'patron@example.com', status: 'member' });
      jest.spyOn(CreditModel.prototype, 'save').mockRejectedValueOnce(new Error('database down'));
      await expect(service.upsertMember(charged())).rejects.toThrow('database down');
      expect(supporters.docs[0]['lastCreditedChargeDate']).toBeUndefined();
      await service.upsertMember(charged());
      expect(balance()).toBe(180000);
      expect(supporters.docs[0]).toMatchObject({ lastCreditedChargeDate: new Date('2026-02-01T00:00:00Z') });
    });

    it('matches the account whatever the case of the Patreon email', async () => {
      account(0);
      const mixed = { ...patreonUser, attributes: { ...patreonUser.attributes, email: 'Patron@Example.com' } };
      const payload = { ...charged(), included: [mixed] } as unknown as Payload;
      await service.upsertMember(payload);
      expect(balance()).toBe(180000);
    });

    it('warns and leaves the charge uncounted when there is no account for the email', async () => {
      const supporter = await service.upsertMember(charged());
      expect(credits.docs).toHaveLength(0);
      expect(supporter.lastCreditedChargeDate).toBeUndefined();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('pu1'));
      expect(String(warn.mock.calls[0][0])).not.toContain('@');
    });

    it('adds nothing when no cap is configured', async () => {
      delete process.env['PATREON_TOKEN_BALANCE_CAP'];
      account(0);
      await service.upsertMember(charged());
      expect(balance()).toBe(0);
    });

    it('does not take a missing payment total for zero', async () => {
      account(0);
      await service.upsertMember(charged({ lifetime_support_cents: undefined }));
      expect(balance()).toBe(180000);
    });

    it.each([
      ['a free trial', { is_free_trial: true }],
      ['a gifted membership', { is_gifted: true }],
      ['a member who has paid nothing', { lifetime_support_cents: 0 }],
      ['a charge without a date', { last_charge_date: null }],
      ['a charge with an unreadable date', { last_charge_date: 'soon' }],
      ['a declined charge', { last_charge_status: 'Declined' }],
      ['a former patron', { patron_status: 'former_patron' }],
      ['a free member', { patron_status: null, last_charge_status: null, last_charge_date: null }],
    ])('adds nothing for %s', async (_name, extra) => {
      account(0);
      await service.upsertMember(charged(extra));
      expect(balance()).toBe(0);
      expect(supporters.docs[0]['lastCreditedChargeDate']).toBeUndefined();
    });
  });

  describe('deletePledge', () => {
    it('marks the supporter lapsed with the date of the last charge', async () => {
      await service.deletePledge(member({ pledge_amount_cents: 500, lifetime_support_cents: 1500, last_charge_date: '2026-02-01T00:00:00Z' }));
      expect(supporters.docs).toHaveLength(1);
      expect(supporters.docs[0]).toMatchObject({ status: 'lapsed', endDate: new Date('2026-02-01T00:00:00Z') });
    });

    it('needs the Patreon user\'s email', async () => {
      await expect(service.deletePledge(member({}, {}, []))).rejects.toThrow(BadRequestException);
    });
  });

  describe('upsertSupporter', () => {
    it('creates a supporter that does not exist yet', async () => {
      const s = await service.upsertSupporter({ id: 'pu1', email: 'a@b.c', status: 'member' });
      expect(s.email).toBe('a@b.c');
      expect(supporters.docs).toHaveLength(1);
    });

    it('finds the supporter by Patreon id when the email has changed, and stores the email in lower case', async () => {
      supporters.add({ id: 'pu1', email: 'Old@b.c', status: 'member', amountCents: 100 });
      const s = await service.upsertSupporter({ id: 'pu1', email: 'New@b.c', status: 'member' });
      expect(s).toMatchObject({ email: 'new@b.c', amountCents: 100 });
    });

    it('updates the supporter with the same email, and a null removes a field', async () => {
      supporters.add({ id: 'pu1', email: 'a@b.c', status: 'member', tiers: '[1]', amountCents: 100 });
      const s = await service.upsertSupporter({ email: 'a@b.c', status: 'lapsed', tiers: null as never });
      expect(s.status).toBe('lapsed');
      expect(s.amountCents).toBe(100);
      expect(s.tiers).toBeUndefined();
    });
  });

  describe('encodeDbKey', () => {
    it('is the SHA-256 HMAC of the input under the session secret', () => {
      expect(service.encodeDbKey('user-1')).toBe(createHmac('sha256', 'secret').update('user-1').digest('hex'));
    });

    it('differs per input and per secret', () => {
      const first = service.encodeDbKey('a');
      expect(service.encodeDbKey('b')).not.toBe(first);
      process.env['SESSION_SECRET'] = 'another';
      expect(service.encodeDbKey('a')).not.toBe(first);
    });
  });
});
