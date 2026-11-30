import type { Observable } from 'rxjs';

import type { Inquiry, InquiryStats } from '../models/inquiry.model';

/** Server-side list query shared by inquiries and project requests. */
export interface ContactInboxQuery {
  page?: number;
  perPage?: number;
  search?: string;
  /** Statuses to include; empty or missing means every status. */
  statuses?: readonly string[];
  /** Inclusive day bounds, `YYYY-MM-DD`. */
  from?: string;
  to?: string;
}

export interface ContactInboxPage {
  items: Inquiry[];
  total: number;
}

export interface ContactInboxApi {
  list(): Observable<Inquiry[]>;
  page(query: ContactInboxQuery): Observable<ContactInboxPage>;
  stats(): Observable<InquiryStats>;
  get(id: string): Observable<Inquiry | null>;
  addNote(id: string, body: string): Observable<Inquiry>;
  addReply(id: string, body: string): Observable<Inquiry>;
  close(id: string, note?: string | null): Observable<Inquiry>;
  remove(id: string): Observable<void>;
  exportCsv(query?: ContactInboxQuery): Observable<Blob>;
}
