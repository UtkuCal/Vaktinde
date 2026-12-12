import { MINUTES_PER_DAY } from '../engine/constraints';
import type { ScheduleResult, TimeSlotGroup } from '../engine/types';

export interface IcsExportOptions {
  /** Takvim etkinliklerinin başlayacağı yerel tarih (varsayılan: bugün) */
  startDate?: Date;
  /** Takvim başlığı */
  calendarName?: string;
  /** Etkinlikten kaç dakika önce bildirim çalsın (varsayılan: 0 = tam saatinde) */
  reminderMinutesBefore?: number;
}

const CRLF = '\r\n';
const EVENT_DURATION_MINUTES = 15;
const MAX_LINE_OCTETS = 75;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  );
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/** RFC 5545 TEXT alanları için özel karakter kaçışı */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** RFC 5545 gereği 75 bayttan uzun satırları UTF-8 karakter sınırını bozmadan katlar */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= MAX_LINE_OCTETS) {
    return line;
  }

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = MAX_LINE_OCTETS;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > limit && current.length > 0) {
      parts.push(current);
      current = char;
      currentBytes = charBytes;
      // Devam satırları başında 1 baytlık boşluk (' ') taşıdığı için kalan bütçe 74 bayt
      limit = MAX_LINE_OCTETS - 1;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    parts.push(current);
  }

  return parts.join(`${CRLF} `);
}

function buildSlotSummary(slot: TimeSlotGroup): string {
  if (slot.doses.length === 1) {
    const dose = slot.doses[0];
    const dosagePart = dose.dosage ? ` (${dose.dosage})` : '';
    return `Vaktinde: ${dose.medicationName}${dosagePart}`;
  }
  const names = slot.doses.map((d) => d.medicationName).join(' + ');
  return `Vaktinde: ${names}`;
}

function buildSlotDescription(slot: TimeSlotGroup): string {
  const lines: string[] = [`Saat ${slot.timeLabel} — Vaktinde günlük planı:`];

  for (const dose of slot.doses) {
    const dosagePart = dose.dosage ? ` (${dose.dosage})` : '';
    const multiPart = dose.totalDoses > 1 ? ` [${dose.doseIndex + 1}/${dose.totalDoses}. doz]` : '';
    lines.push(`• ${dose.medicationName}${dosagePart}${multiPart}`);

    if (dose.badges.length > 0) {
      lines.push(`  Kurallar: ${dose.badges.map((b) => b.label).join(' | ')}`);
    }
    if (dose.notes) {
      lines.push(`  Not: ${dose.notes}`);
    }
  }

  lines.push('');
  lines.push('Not: Bu hatırlatıcı tıbbi tavsiye yerine geçmez; doktorunuzun önerisi esastır.');
  return lines.join('\n');
}

/** Çözülmüş planı RFC 5545 uyumlu günlük tekrarlı .ics metnine dönüştürür */
export function generateIcsContent(
  result: ScheduleResult,
  options: IcsExportOptions = {},
): string {
  const baseDate = options.startDate ? new Date(options.startDate.getTime()) : new Date();
  const calendarName = options.calendarName ?? 'Vaktinde İlaç & Takviye Planı';
  const reminderMinutes = Math.max(0, Math.round(options.reminderMinutesBefore ?? 0));
  const dtStamp = formatUtcTimestamp(baseDate);
  const dateStamp = `${baseDate.getFullYear()}${pad2(baseDate.getMonth() + 1)}${pad2(baseDate.getDate())}`;

  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vaktinde//Ilac ve Takviye Zamanlayici//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const slot of result.slots) {
    const normalizedMinutes =
      ((Math.round(slot.timeMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    const hours = Math.floor(normalizedMinutes / 60);
    const mins = normalizedMinutes % 60;

    const eventStart = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      hours,
      mins,
      0,
      0,
    );
    const eventEnd = new Date(eventStart.getTime() + EVENT_DURATION_MINUTES * 60_000);

    const summary = buildSlotSummary(slot);
    const description = buildSlotDescription(slot);
    const trigger = reminderMinutes === 0 ? 'PT0M' : `-PT${reminderMinutes}M`;

    rawLines.push(
      'BEGIN:VEVENT',
      `UID:vaktinde-${dateStamp}-slot-${normalizedMinutes}@vaktinde.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatLocalDateTime(eventStart)}`,
      `DTEND:${formatLocalDateTime(eventEnd)}`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:${trigger}`,
      `DESCRIPTION:${escapeIcsText(summary)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }

  rawLines.push('END:VCALENDAR');

  return `${rawLines.map(foldIcsLine).join(CRLF)}${CRLF}`;
}

/** Tarayıcıda .ics takvim dosyasını kullanıcıya indirir */
export function downloadIcsFile(
  result: ScheduleResult,
  filename: string = 'vaktinde-plan.ics',
  options?: IcsExportOptions,
): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }

  const content = generateIcsContent(result, options);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
