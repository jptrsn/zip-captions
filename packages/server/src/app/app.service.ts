import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Supporter, SupporterDocument } from './models/supporter.model';
import { Model } from 'mongoose';
import { PatreonChargeAttributes, PatreonMembersCreateWebhookPayload, PatreonPledgeCreateWebhookPayload, PatreonPledgeUpdateWebhookPayload, PatreonUserObject, PatreonWebhookPayload } from './models/patreon.model';
import { createHmac } from 'crypto';
import { User } from './modules/user/models/user.model';
import { CreditAdd, CreditProvider } from './modules/user/models/credit-add.model';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(@InjectModel(Supporter.name) private supporterModel: Model<Supporter>,
              @InjectModel(User.name) private userModel: Model<User>,
              @InjectModel(CreditAdd.name) private creditAdd: Model<CreditAdd>) {}

  async upsertMember(payload: PatreonWebhookPayload): Promise<SupporterDocument> {
    if (payload.data.type !== 'member') {
      throw new BadRequestException('Invalid payload type');
    }
    const userObject = payload.included.find((inc) => inc.type === 'user') as PatreonUserObject | undefined;
    if (!userObject) {
      console.log('no user info in body', JSON.stringify(payload.included));
    }

    const data = payload.data as PatreonMembersCreateWebhookPayload;
    const email = userObject?.attributes?.email || data.attributes.email;
    const id = userObject?.id;
    const displayName = userObject?.attributes?.full_name || data.attributes.full_name;

    if (!email || !id || !displayName) {
      console.log('field missing for update', email, id, displayName);
      throw new BadRequestException();
    }

    const record: Supporter = {
      id,
      status: data.attributes.is_follower ? 'follower' : 'member',
      email,
      displayName,
      amountCents: data.attributes.will_pay_amount_cents,
      totalContribution: data.attributes.lifetime_support_cents
    }
    if (data.relationships.currently_entitled_tiers) {
      record.tiers = JSON.stringify(data.relationships.currently_entitled_tiers.data);
    }
    const supporter = await this.upsertSupporter(record);
    await this.creditLatestCharge(supporter, data.attributes);
    return supporter;
  }

  async markMemberDeleted(payload: PatreonWebhookPayload): Promise<SupporterDocument> {
    if (payload.data.type !== 'member') {
      throw new BadRequestException('Invalid payload type');
    }
    const userObject = payload.included.find((inc) => inc.type === 'user') as PatreonUserObject | undefined;
    if (!userObject) {
      console.log('no user info in body', JSON.stringify(payload.included));
    }

    const data = payload.data as PatreonMembersCreateWebhookPayload;
    const email = userObject?.attributes.email || data.attributes.email;
    const id = userObject?.id;
    const displayName = userObject?.attributes.full_name || data.attributes.full_name;

    if (!email || !id || !displayName) {
      console.log('field missing for update', email, id, displayName);
      throw new BadRequestException();
    }

    const record: Supporter = {
      id,
      status: 'deleted',
      email,
      displayName,
      amountCents: data.attributes.will_pay_amount_cents,
      totalContribution: data.attributes.lifetime_support_cents,
      deletedAt: new Date()
    }
    if (data.relationships.currently_entitled_tiers) {
      record.tiers = JSON.stringify(data.relationships.currently_entitled_tiers.data);
    } else {
      record.tiers = null;
    }
    return this.upsertSupporter(record);
  }

  async createPledge(payload: PatreonWebhookPayload): Promise<SupporterDocument> {
    if (payload.data.type !== 'member') {
      throw new BadRequestException('Invalid payload type');
    }
    const userObject = payload.included.find((inc) => inc.type === 'user') as PatreonUserObject | undefined;
    if (!userObject?.attributes.email) {
      console.log('no user info in body', payload, userObject)
      throw new BadRequestException('No user info found');
    }

    const data = payload.data as PatreonPledgeCreateWebhookPayload;
    const record: Supporter = {
      id: userObject.id,
      status: 'pledge',
      email: userObject.attributes.email,
      displayName: userObject.attributes.full_name,
      amountCents: data.attributes.amount_cents ?? data.attributes.will_pay_amount_cents
    }
    if (data.relationships.currently_entitled_tiers) {
      record.tiers = JSON.stringify(data.relationships.currently_entitled_tiers.data);
    }
    const supporter = await this.upsertSupporter(record);
    await this.creditLatestCharge(supporter, data.attributes);
    return supporter;
  }

  async updatePledge(payload: PatreonWebhookPayload): Promise<SupporterDocument> {
    if (payload.data.type !== 'member') {
      throw new BadRequestException('Invalid payload type');
    }
    const userObject = payload.included.find((inc) => inc.type === 'user') as PatreonUserObject | undefined;
    if (!userObject?.attributes.email) {
      console.log('no user info in body', payload, userObject)
      throw new BadRequestException('No user info found');
    }

    const data = payload.data as PatreonPledgeUpdateWebhookPayload;

    const record: Partial<Supporter> = {
      id: userObject.id,
      status: data.attributes.last_charge_status === 'Paid' ? data.attributes.patron_status : 'lapsed',
      email: userObject.attributes.email,
      displayName: userObject.attributes.full_name,
      amountCents: data.attributes.pledge_amount_cents ?? data.attributes.will_pay_amount_cents,
    }
    if (data.attributes.pledge_relationship_start) {
      record.startDate = new Date(data.attributes.pledge_relationship_start)
    }
    if (data.relationships.currently_entitled_tiers) {
      record.tiers = JSON.stringify(data.relationships.currently_entitled_tiers.data);
    }
    const s = await this.upsertSupporter(record);
    await this.creditLatestCharge(s, data.attributes);
    return s;
  }

  async deletePledge(payload: PatreonWebhookPayload): Promise<any> {
    if (payload.data.type !== 'member') {
      throw new BadRequestException('Invalid payload type');
    }
    const userObject = payload.included.find((inc) => inc.type === 'user') as PatreonUserObject | undefined;
    if (!userObject?.attributes.email) {
      console.log('no user info in body', payload, userObject)
      throw new BadRequestException('No user info found');
    }

    const data = payload.data as PatreonPledgeUpdateWebhookPayload;
    const record: Partial<Supporter> = {
      id: userObject.id,
      status: 'lapsed',
      email: userObject.attributes.email,
      displayName: userObject.attributes.full_name,
      amountCents: data.attributes.pledge_amount_cents ?? data.attributes.will_pay_amount_cents,
      totalContribution: data.attributes.lifetime_support_cents,
      endDate: new Date(data.attributes.last_charge_date)
    };
    if (data.relationships.currently_entitled_tiers) {
      record.tiers = JSON.stringify(data.relationships.currently_entitled_tiers.data);
    }

    await this.upsertSupporter(record);
  }

  async upsertSupporter(record: Partial<Supporter>): Promise<SupporterDocument> {
    // Accounts store their email in lower case, and supporters are matched to accounts by email
    record = { ...record, email: record.email.trim().toLowerCase() };
    // By Patreon id first: the email can change, and older records may have it in mixed case
    let supporter = record.id ? await this.findSupporter({ id: record.id }) : null;
    supporter ??= await this.findSupporter({ email: record.email });
    if (!supporter) {
      supporter = new this.supporterModel(record);
    } else {
      for (const k of Object.keys(record)) {
        if (record[k] === null) {
          // `delete` does nothing on a Mongoose document; set() with undefined removes the field
          supporter.set(k, undefined);
        } else {
          supporter[k] = record[k];
        }
      }
    }
    await supporter.save();
    return supporter;
  }

  async findSupporter(props: Partial<Supporter>): Promise<SupporterDocument | undefined> {
    return this.supporterModel.findOne(props);
  }

  encodeDbKey(input: string): string {
    const hmac = createHmac('sha256', process.env.SESSION_SECRET);
    hmac.update(input);
    return hmac.digest('hex');
  }

  /**
   * Tops the supporter's credit up to the cap, once per successful charge. Patreon reports a charge with
   * members:update, but sends the same event (with the same last charge) for any other change to the member, so the
   * date of the charge is recorded and later events for it add nothing.
   */
  private async creditLatestCharge(supporter: SupporterDocument, attributes: PatreonChargeAttributes): Promise<void> {
    const capStr = process.env.PATREON_TOKEN_BALANCE_CAP;
    if (!capStr || attributes.last_charge_status !== 'Paid' || attributes.patron_status !== 'active_patron' || !attributes.last_charge_date) {
      return;
    }
    const chargeDate = new Date(attributes.last_charge_date);
    if (supporter.lastCreditedChargeDate && chargeDate <= supporter.lastCreditedChargeDate) {
      return;
    }

    const user = await this.userModel.findOne({ primaryEmail: supporter.email });
    if (!user) {
      // Not recorded as credited, so a later event for this charge still counts once the account exists
      this.logger.warn(`No account matches the email of Patreon supporter ${supporter.id}: no credit added`);
      return;
    }

    const curr = user.creditBalance ?? 0;
    const addAmount = parseInt(capStr) - curr;
    if (addAmount > 0) {
      const balanceAdd = new this.creditAdd({
        userId: user.id,
        provider: CreditProvider.MONTHLY_PATREON,
        creditsAdded: addAmount
      });
      await balanceAdd.save();
      user.creditBalance = curr + addAmount;
      await user.save();
    }
    supporter.lastCreditedChargeDate = chargeDate;
    await supporter.save();
    this.logger.log(`Patreon supporter ${supporter.id}: ${Math.max(0, addAmount)} credits added`);
  }
}
