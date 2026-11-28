import { Paise } from './money';
/** Positive = party owes us (customer) or we owe party (supplier). Advances make it negative. */
export const partyBalance = (opening: Paise, billed: Paise, settled: Paise): Paise => opening + billed - settled;
export const documentBalance = (total: Paise, settled: Paise): Paise => total - settled;
export const isOverdue = (dueDate: string | null, balance: Paise, today: string) => !!dueDate && balance > 0 && dueDate < today;
