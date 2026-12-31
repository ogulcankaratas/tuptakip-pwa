import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Plus } from 'lucide-react';

interface MobileHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  onBack?: () => void;
  onAdd?: () => void;
  addLabel?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Editorial Cobalt & Periwinkle Bento üst başlık çubuğu:
 * Obsidyen zemin üzerinde dairesel geri butonu, net başlık ve kobalt (+) / özel aksiyon.
 */
export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  subtitle,
  backTo,
  onBack,
  onAdd,
  addLabel = 'Yeni Ekle',
  rightSlot
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    <header className="no-print sticky top-[34px] z-30 bg-[#0D0E12]/95 backdrop-blur-md text-white">
      <div className="min-h-[60px] px-3.5 py-2 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Geri"
          className="w-10 h-10 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-white grid place-items-center active:scale-95 transition shrink-0"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.6] -ml-0.5" />
        </button>

        <div className="min-w-0 flex-1 text-center px-1">
          <h1 className="text-[17px] font-extrabold tracking-tight text-white truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[11px] font-medium text-slate-400 truncate mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="min-w-[40px] h-10 flex items-center justify-end shrink-0">
          {onAdd ? (
            <button
              type="button"
              onClick={onAdd}
              aria-label={addLabel}
              className="w-10 h-10 rounded-full bg-[#1A3BF5] hover:bg-[#2345FA] text-white grid place-items-center shadow-[0_6px_16px_rgba(26,59,245,0.45)] active:scale-95 transition"
            >
              <Plus className="w-5 h-5 stroke-[2.8]" />
            </button>
          ) : (
            rightSlot ?? null
          )}
        </div>
      </div>
    </header>
  );
};
