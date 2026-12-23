'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Printer, Download, Calendar, Clock, Building2, UserCheck, ShieldCheck } from 'lucide-react';
import { IdentiqaBrand } from '@/components/brand/identiqa-brand';

export interface VisitorPassCardData {
  passCode: string;
  status: string;
  issuedAt: string;
  validFrom: string;
  expiresAt: string;
  qrDataUrl: string;
  visitor: {
    visitorCode?: string | null;
    fullName: string;
    company?: string | null;
    department?: string | null;
    personToMeet: string;
    purposeOfVisit?: string | null;
    visitDate: string;
    visitTime?: string | null;
    photoData?: string | null;
    approvedBy?: string | null;
  };
}

const PASS_STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  USED: 'bg-blue-100 text-blue-800 border-blue-200',
  EXPIRED: 'bg-amber-100 text-amber-800 border-amber-200',
  REVOKED: 'bg-red-100 text-red-800 border-red-200',
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  let out = text;
  while (out.length > 3 && ctx.measureText(out).width > maxWidth) {
    out = out.slice(0, -4) + '...';
  }
  ctx.fillText(out, x, y);
}

export function VisitorPassCard({ data }: { data: VisitorPassCardData }) {
  const [downloading, setDownloading] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const visitDateDisplay = data.visitor.visitDate
    ? new Date(data.visitor.visitDate).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })
    : '-';

  const validUntilDisplay = new Date(data.expiresAt).toLocaleString('en-IN', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleDownloadFullPass = async () => {
    if (!data.qrDataUrl) return;
    setDownloading(true);
    try {
      const width = 760;
      const height = 980;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Outer border
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, width - 6, height - 6);

      // Header bar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, 118);

      // Monogram badge IDQ
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(32, 32, 68, 52);
      ctx.strokeRect(32, 32, 68, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('IDQ', 47, 66);

      // Company title
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('Identiqa Technologies', 118, 56);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px system-ui, -apple-system, sans-serif';
      ctx.fillText('Identiqa Visitor Management System', 118, 84);

      // Visitor Pass badge top right
      ctx.fillStyle = '#10b981';
      ctx.fillRect(width - 172, 38, 136, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`PASS: ${data.status}`, width - 156, 62);

      // Visitor Name & Company
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      drawTruncatedText(ctx, data.visitor.fullName, 36, 178, width - 72);

      ctx.fillStyle = '#475569';
      ctx.font = '20px system-ui, -apple-system, sans-serif';
      drawTruncatedText(
        ctx,
        `${data.visitor.company || 'Guest Visitor'}${data.visitor.visitorCode ? `  •  Ref: ${data.visitor.visitorCode}` : ''}`,
        36,
        214,
        width - 72
      );

      // QR Container box
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(36, 244, width - 72, 410);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 244, width - 72, 410);

      const qrImg = await loadImage(data.qrDataUrl);
      const qrSize = 320;
      const qrX = (width - qrSize) / 2;
      const qrY = 266;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px monospace';
      const codeWidth = ctx.measureText(data.passCode).width;
      ctx.fillText(data.passCode, (width - codeWidth) / 2, 628);

      // Details grid
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(36, 680);
      ctx.lineTo(width - 36, 680);
      ctx.stroke();

      const drawField = (label: string, val: string, x: number, y: number, maxW: number) => {
        ctx.fillStyle = '#64748b';
        ctx.font = '15px system-ui, -apple-system, sans-serif';
        ctx.fillText(label, x, y);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
        drawTruncatedText(ctx, val, x, y + 30, maxW);
      };

      drawField('PERSON TO MEET', data.visitor.personToMeet, 36, 718, 320);
      drawField('DEPARTMENT', data.visitor.department || 'General', 400, 718, 320);
      drawField('VISIT DATE & TIME', `${visitDateDisplay}${data.visitor.visitTime ? ` · ${data.visitor.visitTime}` : ''}`, 36, 800, 320);
      drawField('VALID UNTIL', validUntilDisplay, 400, 800, 320);

      // Footer
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(3, height - 86, width - 6, 83);
      ctx.fillStyle = '#334155';
      ctx.font = '15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Approved by ${data.visitor.approvedBy || 'Reception Desk'} · Single-Entry Pass`, 36, height - 50);
      ctx.fillStyle = '#64748b';
      ctx.font = '14px system-ui, -apple-system, sans-serif';
      ctx.fillText(`© ${new Date().getFullYear()} Identiqa Technologies · Identiqa Visitor Management System`, 36, height - 22);

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `${data.passCode}-identiqa-visitor-pass.png`;
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        id="printable-visitor-pass"
        className="mx-auto max-w-md rounded-2xl border-2 border-slate-900 bg-white text-slate-900 shadow-lg overflow-hidden print:shadow-none print:border print:max-w-sm"
      >
        {/* Top Corporate Banner */}
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between gap-3">
          <IdentiqaBrand variant="light" compact />
          <Badge variant="outline" className="border-white/30 text-white text-[10px] uppercase tracking-wider shrink-0">
            Visitor Pass
          </Badge>
        </div>

        {/* Pass Body */}
        <div className="p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {data.visitor.photoData ? (
                <img
                  src={data.visitor.photoData}
                  alt={data.visitor.fullName}
                  className="h-14 w-14 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-lg font-bold text-slate-700 shrink-0">
                  {data.visitor.fullName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 truncate">{data.visitor.fullName}</h3>
                <p className="text-xs text-slate-600 flex items-center gap-1 truncate">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {data.visitor.company || 'Guest Visitor'}
                </p>
                {data.visitor.visitorCode && (
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                    Ref: {data.visitor.visitorCode}
                  </p>
                )}
              </div>
            </div>
            <Badge className={PASS_STATUS_STYLES[data.status] || 'bg-slate-100 text-slate-700'}>
              {data.status}
            </Badge>
          </div>

          {/* QR Code Centerpiece */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            <img
              src={data.qrDataUrl}
              alt={`QR Pass ${data.passCode}`}
              className="h-44 w-44 rounded-lg bg-white p-2 border border-slate-200"
            />
            <p className="mt-2 font-mono text-xs font-semibold tracking-wider text-slate-800">
              {data.passCode}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Present this QR code at Identiqa Security Gate
            </p>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-100 pt-4">
            <div>
              <span className="text-slate-400 block">Person to Meet</span>
              <span className="font-semibold text-slate-800 flex items-center gap-1 mt-0.5">
                <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                {data.visitor.personToMeet}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Department</span>
              <span className="font-semibold text-slate-800 mt-0.5 block">
                {data.visitor.department || 'General'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Visit Date</span>
              <span className="font-semibold text-slate-800 flex items-center gap-1 mt-0.5">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                {visitDateDisplay}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Valid Until</span>
              <span className="font-semibold text-slate-800 flex items-center gap-1 mt-0.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                {validUntilDisplay}
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Approved by {data.visitor.approvedBy || 'Reception Desk'}
            </span>
            <span>Single-Entry Pass</span>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-100 px-5 py-2.5 text-center text-[10px] text-slate-500 border-t border-slate-200">
          © {new Date().getFullYear()} Identiqa Technologies · Identiqa Visitor Management System
        </div>
      </div>

      {/* Action Buttons (hidden when printing) */}
      <div className="flex justify-center gap-3 print:hidden">
        <Button variant="outline" size="sm" onClick={handleDownloadFullPass} disabled={downloading}>
          <Download className="mr-2 h-4 w-4" />
          {downloading ? 'Preparing Pass...' : 'Download Visitor Pass'}
        </Button>
        <Button size="sm" onClick={handlePrint} className="bg-slate-900 hover:bg-slate-800 text-white">
          <Printer className="mr-2 h-4 w-4" />
          Print Visitor Pass
        </Button>
      </div>
    </div>
  );
}
