// components/match/DownloadPDF.tsx
import { FileDown } from 'lucide-react';
import type { MatchRound } from '../../types';

interface DownloadPDFProps {
  rounds: MatchRound[];
  sessionName: string;
  dateStr: string;
  playerCount: number;
  courts: number[];
  gamesPlayed: Record<string, number>;
}

export default function DownloadPDF({
  rounds,
  sessionName,
  dateStr,
  playerCount,
  courts,
  gamesPlayed,
}: DownloadPDFProps) {
  const handleDownload = async () => {
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginL = 14;
      const marginR = pageWidth - 14;
      const contentWidth = marginR - marginL;
      let y = 20;

      const checkPageBreak = (neededSpace: number) => {
        if (y + neededSpace > pageHeight - 15) {
          doc.addPage();
          doc.setPage(doc.internal.getNumberOfPages());
          y = 20;
        }
      };

      // HEADER
      doc.setFillColor(15, 23, 42);
      doc.rect(marginL, y - 6, contentWidth, 16, 'F');
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text(sessionName || 'Badminton Boys', pageWidth / 2, y + 2, { align: 'center' });
      y += 14;

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(150, 150, 150);
      doc.text(
        `${dateStr}  ·  ${playerCount} Players  ·  Courts: ${courts.join(', ')}`,
        pageWidth / 2, y, { align: 'center' }
      );
      y += 10;

      // ROUNDS
      const roundsList = (Array.isArray(rounds) ? rounds : [])
        .filter(Boolean)
        .sort((a, b) => (a.roundNumber || 0) - (b.roundNumber || 0));

      roundsList.forEach((round: any) => {
        const assignments = Array.isArray(round.assignments) ? round.assignments : [];
        const resting = Array.isArray(round.resting) ? round.resting : [];
        const blockHeight = 8 + assignments.length * 16 + (resting.length > 0 ? 8 : 0) + 6;
        checkPageBreak(blockHeight);

        // Round header
        doc.setFillColor(30, 41, 59);
        doc.roundedRect(marginL, y, contentWidth, 8, 1, 1, 'F');
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(34, 211, 238);
        doc.text(`ROUND ${round.roundNumber || ''}`, marginL + 4, y + 5.5);
        doc.setFontSize(7);
        if ((round.roundNumber || 0) <= 3) {
          doc.setTextColor(163, 230, 53);
          doc.text('FREE MIX', marginR - 4, y + 5.5, { align: 'right' });
        } else {
          doc.setTextColor(251, 191, 36);
          doc.text('SKILL MATCH', marginR - 4, y + 5.5, { align: 'right' });
        }
        y += 10;

        // Court rows
        assignments.forEach((match: any, idx: number) => {
          const team1 = (Array.isArray(match.team1) ? match.team1 : [])
            .map((p: any) => (typeof p === 'string' ? p : p?.name || '')).filter(Boolean).join(' & ');
          const team2 = (Array.isArray(match.team2) ? match.team2 : [])
            .map((p: any) => (typeof p === 'string' ? p : p?.name || '')).filter(Boolean).join(' & ');

          const rowH = 14;
          const halfW = (contentWidth - 24) / 2;

          doc.setDrawColor(51, 65, 85);
          doc.setLineWidth(0.3);
          doc.rect(marginL, y, contentWidth, rowH);

          // Court label
          doc.setFillColor(15, 23, 42);
          doc.rect(marginL, y, 22, rowH, 'F');
          doc.setFontSize(7);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 116, 139);
          doc.text('COURT', marginL + 11, y + 4.5, { align: 'center' });
          doc.setFontSize(11);
          doc.setTextColor(255, 255, 255);
          doc.text(String(match.court || ''), marginL + 11, y + 10.5, { align: 'center' });

          // Team 1
          const t1X = marginL + 23;
          doc.setFillColor(idx % 2 === 0 ? 248 : 241, idx % 2 === 0 ? 250 : 245, idx % 2 === 0 ? 252 : 248);
          doc.rect(t1X, y, halfW, rowH, 'F');
          doc.setFontSize(8.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(team1 || 'TBD', t1X + halfW / 2, y + rowH / 2 + 1.5, { align: 'center', maxWidth: halfW - 4 });

          // VS
          const vsX = t1X + halfW;
          doc.setFillColor(226, 232, 240);
          doc.rect(vsX, y, 8, rowH, 'F');
          doc.setFontSize(7);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(100, 116, 139);
          doc.text('VS', vsX + 4, y + rowH / 2 + 1.5, { align: 'center' });

          // Team 2
          const t2X = vsX + 8;
          doc.setFillColor(idx % 2 === 0 ? 248 : 241, idx % 2 === 0 ? 250 : 246, idx % 2 === 0 ? 252 : 248);
          doc.rect(t2X, y, halfW, rowH, 'F');
          doc.setFontSize(8.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(team2 || 'TBD', t2X + halfW / 2, y + rowH / 2 + 1.5, { align: 'center', maxWidth: halfW - 4 });

          y += rowH;
        });

        // Resting
        if (resting.length > 0) {
          const restNames = resting
            .map((p: any) => (typeof p === 'string' ? p : p?.name || '')).filter(Boolean).join(', ');
          doc.setFillColor(254, 243, 199);
          doc.rect(marginL, y, contentWidth, 7, 'F');
          doc.setDrawColor(251, 191, 36);
          doc.setLineWidth(0.3);
          doc.rect(marginL, y, contentWidth, 7);
          doc.setFontSize(8);
          doc.setFont('helvetica', 'italic');
          doc.setTextColor(146, 64, 14);
          doc.text(`Resting: ${restNames}`, marginL + 3, y + 4.8);
          y += 7;
        }
        y += 5;
      });

      // GAMES PLAYED SUMMARY
      if (gamesPlayed && Object.keys(gamesPlayed).length > 0) {
        checkPageBreak(40);
        y += 4;

        doc.setFillColor(15, 23, 42);
        doc.rect(marginL, y, contentWidth, 8, 'F');
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(52, 211, 153);
        doc.text('GAMES PLAYED SUMMARY', marginL + 4, y + 5.5);
        y += 10;

        const sorted = Object.entries(gamesPlayed).sort((a, b) => b[1] - a[1]);
        const colW = contentWidth / 3;

        sorted.forEach(([name, count], idx) => {
          checkPageBreak(8);
          const col = idx % 3;
          const colX = marginL + col * colW;

          if (col === 0) {
            doc.setFillColor(idx % 6 < 3 ? 248 : 241, idx % 6 < 3 ? 250 : 245, idx % 6 < 3 ? 252 : 248);
            doc.rect(marginL, y, contentWidth, 7, 'F');
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.2);
            doc.rect(marginL, y, contentWidth, 7);
          }

          const safeName = typeof name === 'string' ? name : (name as any)?.name || '';
          doc.setFontSize(9);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(30, 41, 59);
          doc.text(`${safeName}:`, colX + 2, y + 5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 118, 110);
          doc.text(`${count}`, colX + colW - 6, y + 5, { align: 'right' });

          if (col === 2 || idx === sorted.length - 1) y += 7;
        });
      }

      // SAVE
      const cleanSession = (sessionName || 'Session').replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_');
      const cleanDate = (dateStr || 'Schedule').replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_');
      doc.save(`${cleanSession}_${cleanDate}.pdf`);

    } catch (error) {
      console.error('PDF export error:', error);
      alert('PDF export failed. Check console for details.');
    }
  };

  if (!rounds || rounds.length === 0) return null;

  return (
    <button
      type="button"
      onClick={handleDownload}
      className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
    >
      <FileDown size={14} /> PDF
    </button>
  );
}