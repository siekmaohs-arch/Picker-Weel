import React from 'react';
import { TOOL_DEFINITIONS } from '../data/presets';
import { AppLanguage, ToolId } from '../types/wheel';
import { ToolIcon } from './ToolIcons';

interface ToolsMenuProps {
  activeTool: ToolId;
  language: AppLanguage;
  onSelectTool: (toolId: ToolId) => void;
  onOpenAllTools: () => void;
}

export const ToolsMenu: React.FC<ToolsMenuProps> = ({
  activeTool,
  language,
  onSelectTool,
  onOpenAllTools,
}) => {
  const col1 = TOOL_DEFINITIONS.filter((t) => t.column === 1);
  const col2 = TOOL_DEFINITIONS.filter((t) => t.column === 2);
  const col3 = TOOL_DEFINITIONS.filter((t) => t.column === 3);

  const renderItem = (tool: (typeof TOOL_DEFINITIONS)[number]) => {
    const isActive = tool.id === activeTool;
    return (
      <button
        key={tool.id}
        type="button"
        onClick={() => onSelectTool(tool.id)}
        className={`w-full min-h-[48px] md:min-h-0 flex items-center gap-3 px-3 md:px-2.5 py-2.5 md:py-2 rounded-lg md:rounded text-left transition-colors cursor-pointer ${
          isActive
            ? 'bg-[#EEF5E7] text-[#245308] font-semibold'
            : 'text-[#1E231B] hover:bg-[#F4F7F1] active:bg-[#E7EFE0]'
        }`}
      >
        <span className="shrink-0">
          <ToolIcon toolId={tool.id} size={28} />
        </span>
        <span className="text-[14px] leading-snug">
          {language === 'km' ? tool.nameKm : tool.name}
        </span>
      </button>
    );
  };

  return (
    <div
      className="fixed md:absolute inset-x-0 bottom-0 md:inset-x-auto md:bottom-auto md:right-0 md:top-full mt-0 md:mt-1 w-full md:w-[740px] max-w-full md:max-w-[96vw] bg-white border-t md:border border-[#D4DCD0] rounded-t-3xl md:rounded-none shadow-2xl px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2 md:p-5 z-50 max-h-[82dvh] overflow-y-auto pw-scroll"
      role="dialog"
      aria-label="Picker Wheel Tools"
    >
      <div className="md:hidden w-10 h-1.5 bg-[#CFD7C9] rounded-full mx-auto mb-3" aria-hidden="true" />
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-1.5">
        <div className="space-y-1">{col1.map(renderItem)}</div>
        <div className="space-y-1">{col2.map(renderItem)}</div>
        <div className="space-y-1">{col3.map(renderItem)}</div>
      </div>

      <button
        type="button"
        onClick={onOpenAllTools}
        className="mt-4 md:mt-5 w-full min-h-[46px] md:min-h-0 py-2.5 border border-[#7C8575] rounded-xl md:rounded-none text-sm font-semibold md:font-medium text-[#1E231B] hover:bg-[#F4F7F1] transition-colors cursor-pointer"
      >
        {language === 'km' ? 'ឧបករណ៍ទាំងអស់ (All Tools)' : 'All Tools'}
      </button>
    </div>
  );
};
