import type {
  ProjectRequestApiStatus,
  ProjectRequestDetailDto,
  ProjectRequestListDto,
  ProjectRequestNoteDto,
  ProjectRequestReplyDto,
  ProjectRequestStatMetricDto,
  ProjectRequestStatsDto,
  ProjectRequestTimelineStepDto,
} from '../models/project-request.api';
import type {
  Inquiry,
  InquiryNote,
  InquiryReply,
  InquiryStats,
  InquiryStatsMetric,
  InquiryStatus,
  InquiryTimelineStep,
} from '../models/inquiry.model';
import type { AppLanguage } from '../../../core/i18n/translations';

import { stampFromIso, toUiInquiryStatus } from './inquiry.mapper';

export function toUiProjectRequestStatus(status: ProjectRequestApiStatus): InquiryStatus {
  return toUiInquiryStatus(status);
}

function serviceLabels(dto: ProjectRequestListDto): string[] {
  const fromList = (dto.services ?? []).map((item) => item.name?.trim() ?? '').filter(Boolean);
  if (fromList.length) {
    const seen = new Set<string>();
    return fromList.filter((label) => {
      if (seen.has(label)) {
        return false;
      }
      seen.add(label);
      return true;
    });
  }
  const single = dto.service?.name?.trim() || '';
  return single ? [single] : [];
}

function mapNote(dto: ProjectRequestNoteDto, locale: AppLanguage): InquiryNote {
  return {
    id: String(dto.id),
    body: dto.body,
    author: dto.author?.name ?? '',
    ...stampFromIso(dto.created_at, locale),
  };
}

function mapReply(dto: ProjectRequestReplyDto, locale: AppLanguage): InquiryReply {
  return {
    id: String(dto.id),
    body: dto.body,
    author: dto.author?.name ?? '',
    ...stampFromIso(dto.created_at, locale),
  };
}

function mapTimelineStep(dto: ProjectRequestTimelineStepDto, locale: AppLanguage): InquiryTimelineStep {
  const stamp = stampFromIso(dto.at, locale);
  return {
    id: dto.key,
    title: dto.title,
    hint: dto.description,
    state: dto.state === 'pending' ? 'todo' : dto.state,
    date: stamp.date,
    time: stamp.time,
  };
}

function mapCore(
  dto: ProjectRequestListDto,
  locale: AppLanguage,
): Omit<Inquiry, 'notes' | 'replies' | 'reply' | 'timeline'> {
  const stamp = stampFromIso(dto.created_at, locale);
  const products = serviceLabels(dto);
  return {
    id: String(dto.id),
    reference: dto.reference,
    customer: dto.name,
    org: dto.organization,
    phone: dto.phone,
    email: dto.email ?? '',
    product: products[0] ?? '',
    products,
    status: toUiProjectRequestStatus(dto.status),
    date: stamp.date,
    time: stamp.time,
    body: dto.message ?? '',
  };
}

export function mapProjectRequestListItem(dto: ProjectRequestListDto, locale: AppLanguage = 'ar'): Inquiry {
  return {
    ...mapCore(dto, locale),
    notes: [],
    replies: [],
    reply: null,
    timeline: [],
  };
}

export function mapProjectRequestDetail(dto: ProjectRequestDetailDto, locale: AppLanguage = 'ar'): Inquiry {
  const notes = (dto.notes ?? []).map((item) => mapNote(item, locale));
  const replies = (dto.replies ?? []).map((item) => mapReply(item, locale));
  return {
    ...mapCore(dto, locale),
    notes,
    replies,
    reply: replies[0] ?? null,
    timeline: (dto.timeline ?? []).map((item) => mapTimelineStep(item, locale)),
  };
}

function mapMetric(dto: ProjectRequestStatMetricDto): InquiryStatsMetric {
  return {
    value: dto.value,
    previous: dto.previous,
    changePct: dto.change_pct,
  };
}

export function mapProjectRequestStats(dto: ProjectRequestStatsDto): InquiryStats {
  return {
    total: mapMetric(dto.total),
    new: mapMetric(dto.new),
    progress: mapMetric(dto.in_progress),
    closed: mapMetric(dto.closed),
  };
}
