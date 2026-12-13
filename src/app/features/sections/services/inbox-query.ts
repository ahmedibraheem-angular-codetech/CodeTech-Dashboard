import { HttpParams } from '@angular/common/http';

import type { InquiryStatus } from '../models/inquiry.model';
import type { ContactInboxQuery } from './contact-inbox.api';
import { toApiInquiryStatus } from './inquiry.mapper';

export function inboxParams(query: ContactInboxQuery = {}): HttpParams {
  let params = new HttpParams();
  if (query.page) {
    params = params.set('page', String(query.page));
  }
  if (query.perPage) {
    params = params.set('per_page', String(query.perPage));
  }
  const search = query.search?.trim();
  if (search) {
    params = params.set('search', search);
  }
  const statuses = (query.statuses ?? [])
    .filter((status) => !!status && status !== 'all')
    .map((status) => toApiInquiryStatus(status as InquiryStatus));
  if (statuses.length) {
    params = params.set('filter[status]', statuses.join(','));
  }
  if (query.from) {
    params = params.set('filter[from]', query.from);
  }
  if (query.to) {
    params = params.set('filter[to]', query.to);
  }
  return params;
}
