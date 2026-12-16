import { Error as MongooseError, Model } from 'mongoose';
import { User } from './models/user.model';

const MAX_ATTEMPTS = 5;

/**
 * Changes a user's credit balance without overwriting a change made at the same time, such as a Patreon top-up while a
 * captioning session is being charged. The write only applies if the balance is still the one `next` was given;
 * otherwise it is read again and recalculated. Every change to `creditBalance` should go through here.
 *
 * Resolves to null when there is no such user.
 */
export async function changeCreditBalance(
  userModel: Model<User>,
  userId: string,
  next: (current: number) => number
): Promise<{ before: number; after: number } | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const user = await userModel.findOne({ id: userId });
    if (!user) {
      return null;
    }
    const before = user.creditBalance ?? 0;
    const after = next(before);
    if (after === before) {
      return { before, after };
    }
    // null also matches a user who has no balance yet
    const result = await userModel.updateOne({ id: userId, creditBalance: user.creditBalance ?? null }, { $set: { creditBalance: after } });
    if (result.matchedCount) {
      return { before, after };
    }
  }
  throw new MongooseError(`The credit balance of user ${userId} kept changing: gave up after ${MAX_ATTEMPTS} attempts`);
}
