import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Plus } from 'lucide-react';

interface MobileHeaderProps {
  title: string;
  backTo?: string;
  onBack?: () => void;
  onAdd?: () => void;
  addLabel?: string;
  rightSlot?: React.ReactNode;
}

/**
 * SignMobile esinli üst turuncu başlık çubuğu:
 * Solda beyaz dairesel geri (<) butonu, ortada başlık, sağda (+) veya özel aksiyon.
 */
export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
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
    <header className="no-print sticky top-[26px] z-30 bg-[#F05A14] text-white shadow-sm">
      <div className="h-[54px] px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Geri"
          className="w-9 h-9 rounded-full bg-white text-[#F05A14] grid place-items-center shadow-xs active:scale-95 transition-transform shrink-0"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.75] -ml-0.5" />
        </button>

        <h1 className="text-[18px] font-bold tracking-tight text-center truncate flex-1 px-1">
          {title}
        </h1>

        <div className="w-9 h-9 flex items-center justify-end shrink-0">
          {onAdd ? (
            <button
              type="button"
              onClick={onAdd}
              aria-label={addLabel}
              className="w-9 h-9 rounded-full bg-white text-[#F05A14] grid place-items-center shadow-xs active:scale-95 transition-transform"
            >
              <Plus className="w-6 h-6 stroke-[3]" />
            </button>
          ) : (
            rightSlot ?? null
          )}
        </div>
      </div>
    </header>
  );
};
