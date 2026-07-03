import {cx, makeRecipe} from '../utils';
interface ToolbarSeparatorProps {
  applyDensity?: boolean;
}

export function ToolbarSeparator({applyDensity}: ToolbarSeparatorProps) {
  return <span className={separatorCn(applyDensity)} aria-hidden="true" />;
}

const separatorCn = (applyDensity?: boolean) => cx('tiptap-editor-separator', applyDensity ? 'tiptap-editor-separator--density' : '');
