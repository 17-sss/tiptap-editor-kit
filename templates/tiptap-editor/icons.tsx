import type {SVGProps} from 'react';

function IconBase({children, ...props}: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      {children}
    </svg>
  );
}

export const AlignCenterIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M8 6h8M5 10h14M8 14h8M5 18h14" /></IconBase>;
export const AlignJustifyIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 6h16M4 10h16M4 14h16M4 18h16" /></IconBase>;
export const AlignLeftIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 6h14M4 10h10M4 14h14M4 18h10" /></IconBase>;
export const AlignRightIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M6 6h14M10 10h10M6 14h14M10 18h10" /></IconBase>;
export const AddRowAfterIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 6h16M4 12h16M12 14v6M9 17h6" /></IconBase>;
export const AddRowBeforeIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 12h16M4 18h16M12 4v6M9 7h6" /></IconBase>;
export const AddColumnAfterIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M6 4v16M12 4v16M14 12h6M17 9v6" /></IconBase>;
export const AddColumnBeforeIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M12 4v16M18 4v16M4 12h6M7 9v6" /></IconBase>;
export const BoldIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M7 5h6a4 4 0 0 1 0 8H7zM7 13h7a3 3 0 0 1 0 6H7z" /></IconBase>;
export const CodeBlockIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m9 18-6-6 6-6M15 6l6 6-6 6" /></IconBase>;
export const Code2Icon = CodeBlockIcon;
export const HeadingIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M6 4v16M18 4v16M6 12h12" /></IconBase>;
export const ImagePlusIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><rect x="4" y="5" width="14" height="14" rx="2" /><path d="m4 15 4-4 3 3 2-2 5 5" /><path d="M19 4v6M16 7h6" /></IconBase>;
export const ItalicIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M10 5h8M6 19h8M14 5l-4 14" /></IconBase>;
export const LinkIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" /></IconBase>;
export const ListIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></IconBase>;
export const ListOrderedIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M10 6h11M10 12h11M10 18h11" /><path d="M4 6h1v4M4 10h2M4 14h2a1 1 0 0 1 0 2H4l2 2" /></IconBase>;
export const ListTodoIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M9 6h12M9 12h12M9 18h12" /><path d="m3 6 1 1 2-2M3 12h3v3H3zM3 18h3v3H3z" /></IconBase>;
export const CalloutIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M5 5h14v10H8l-3 3z" /></IconBase>;
export const MoonStarIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M12 3a7 7 0 1 0 9 9 6 6 0 0 1-9-9" /><path d="M19 3v4M17 5h4" /></IconBase>;
export const BlockquoteIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M7 7h4v6H7zM15 7h4v6h-4zM7 13l-2 4M15 13l-2 4" /></IconBase>;
export const Redo2Icon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m15 14 4-4-4-4" /><path d="M19 10H8a4 4 0 1 0 0 8h1" /></IconBase>;
export const BanIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M5 12h14" /></IconBase>;
export const StrikeIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M5 12h14M16 6a4 4 0 0 0-4-2c-2 0-4 1-4 3 0 4 8 2 8 6 0 2-2 3-4 3a5 5 0 0 1-4-2" /></IconBase>;
export const SubscriptIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m4 5 8 10M12 5 4 15M16 19h4M18 15v4" /></IconBase>;
export const SunIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></IconBase>;
export const TableIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16M15 4v16" /></IconBase>;
export const MergeCellsIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 4h16v16H4zM4 10h16M4 14h16M10 4v16M14 4v16" /></IconBase>;
export const DeleteColumnIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M5 4h14v16H5zM10 4v16M14 4v16M8 2l8 20" /></IconBase>;
export const DeleteRowIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 5h16v14H4zM4 10h16M4 14h16M2 8l20 8" /></IconBase>;
export const SuperscriptIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m4 15 8-10M4 5l8 10M16 9h4M18 5v4" /></IconBase>;
export const DeleteTableIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" /></IconBase>;
export const UnderlineIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M6 4v6a6 6 0 0 0 12 0V4M4 20h16" /></IconBase>;
export const HeaderColumnIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M9 4v16M4 9h16" /></IconBase>;
export const HeaderRowIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></IconBase>;
export const Undo2Icon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m9 14-4-4 4-4" /><path d="M5 10h11a4 4 0 1 1 0 8h-1" /></IconBase>;
export const ClearIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M18 6 6 18M6 6l12 12" /></IconBase>;
export const HighlighterIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m9 11 6-6 4 4-6 6-4-4zM4 20h10M7 14l-3 3 3 3 3-3" /></IconBase>;
export const ChevronDownIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m6 9 6 6 6-6" /></IconBase>;
export const CheckIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="m5 12 4 4L19 6" /></IconBase>;
export const ArrowLeftIcon = (props: SVGProps<SVGSVGElement>) => <IconBase {...props}><path d="M19 12H5M12 19l-7-7 7-7" /></IconBase>;

export {
  AlignCenterIcon as LuAlignCenter,
  AlignJustifyIcon as LuAlignJustify,
  AlignLeftIcon as LuAlignLeft,
  AlignRightIcon as LuAlignRight,
  AddRowAfterIcon as LuBetweenHorizontalEnd,
  AddRowBeforeIcon as LuBetweenHorizontalStart,
  AddColumnAfterIcon as LuBetweenVerticalEnd,
  AddColumnBeforeIcon as LuBetweenVerticalStart,
  BoldIcon as LuBold,
  CodeBlockIcon as LuCode,
  Code2Icon as LuCodeXml,
  HeadingIcon as LuHeading,
  ImagePlusIcon as LuImagePlus,
  ItalicIcon as LuItalic,
  LinkIcon as LuLink,
  ListIcon as LuList,
  ListOrderedIcon as LuListOrdered,
  ListTodoIcon as LuListTodo,
  CalloutIcon as LuMessageSquareQuote,
  MoonStarIcon as LuMoonStar,
  BlockquoteIcon as LuQuote,
  Redo2Icon as LuRedo2,
  BanIcon as LuSeparatorHorizontal,
  StrikeIcon as LuStrikethrough,
  SubscriptIcon as LuSubscript,
  SunIcon as LuSun,
  TableIcon as LuTable,
  MergeCellsIcon as LuTableCellsMerge,
  DeleteColumnIcon as LuTableColumnsSplit,
  DeleteRowIcon as LuTableRowsSplit,
  SuperscriptIcon as LuSuperscript,
  DeleteTableIcon as LuTrash2,
  UnderlineIcon as LuUnderline,
  HeaderColumnIcon as LuPanelLeft,
  HeaderRowIcon as LuPanelTop,
  Undo2Icon as LuUndo2,
};
