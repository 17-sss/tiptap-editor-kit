import {ChangeEvent, ClipboardEvent, CSSProperties, DragEvent, MouseEvent, forwardRef, useCallback} from 'react';

export type {
  TiptapEditorChangePayload,
  TiptapEditorProps,
  TiptapEditorTheme,
  TiptapImageUploadHandler,
} from './types';

import {EditorContent} from '@tiptap/react';
import {
  LuAlignCenter as AlignCenterIcon,
  LuAlignJustify as AlignJustifyIcon,
  LuAlignLeft as AlignLeftIcon,
  LuAlignRight as AlignRightIcon,
  LuBetweenHorizontalEnd as AddRowAfterIcon,
  LuBetweenHorizontalStart as AddRowBeforeIcon,
  LuBetweenVerticalEnd as AddColumnAfterIcon,
  LuBetweenVerticalStart as AddColumnBeforeIcon,
  LuBold as BoldIcon,
  LuCode as CodeBlockIcon,
  LuCodeXml as Code2Icon,
  LuHeading as HeadingIcon,
  LuImagePlus as ImagePlusIcon,
  LuItalic as ItalicIcon,
  LuLink as LinkIcon,
  LuList as ListIcon,
  LuListOrdered as ListOrderedIcon,
  LuListTodo as ListTodoIcon,
  LuMessageSquareQuote as CalloutIcon,
  LuMoonStar as MoonStarIcon,
  LuQuote as BlockquoteIcon,
  LuRedo2 as Redo2Icon,
  LuSeparatorHorizontal as BanIcon,
  LuStrikethrough as StrikeIcon,
  LuSubscript as SubscriptIcon,
  LuSun as SunIcon,
  LuTable as TableIcon,
  LuTableCellsMerge as MergeCellsIcon,
  LuTableColumnsSplit as DeleteColumnIcon,
  LuTableRowsSplit as DeleteRowIcon,
  LuSuperscript as SuperscriptIcon,
  LuTrash2 as DeleteTableIcon,
  LuUnderline as UnderlineIcon,
  LuPanelLeft as HeaderColumnIcon,
  LuPanelTop as HeaderRowIcon,
  LuUndo2 as Undo2Icon,
} from './icons';

import {CalloutToolbarButton} from './components/CalloutToolbarButton';
import {
  ColorIndicatorIcon,
  ColorToolbarButton,
  HighlightColorIcon,
  TextColorIcon,
} from './components/ColorToolbarButton';
import {LinkPopover} from './components/LinkPopover';
import {MobileSubToolbar} from './components/MobileSubToolbar';
import {ToolbarButton} from './components/ToolbarButton';
import {ToolbarDropdown} from './components/ToolbarDropdown';
import {ToolbarSeparator} from './components/ToolbarSeparator';
import {
  DEFAULT_TIPTAP_CALLOUT_BORDER_WIDTH,
  DEFAULT_TIPTAP_CONTENT,
  DEFAULT_TIPTAP_DENSITY_MIN_HEIGHT,
  DEFAULT_TIPTAP_MIN_HEIGHT,
  TIPTAP_ACCEPTED_IMAGE_TYPE,
  TIPTAP_MAX_IMAGE_FILE_SIZE,
  TIPTAP_UPLOAD_LIMIT,
  TIPTAP_CALLOUT_BORDER_WIDTH_OPTIONS,
  TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS,
  TIPTAP_HEADING_LEVELS,
} from './constants';
import {useFixedInEditorArea, useTiptapEditor} from './index.hooks';
import {
  DEFAULT_TIPTAP_CALLOUT_BORDER_COLOR,
  DEFAULT_TIPTAP_DARK_CALLOUT_BACKGROUND_COLOR,
  DEFAULT_TIPTAP_LIGHT_CALLOUT_BACKGROUND_COLOR,
  DEFAULT_TIPTAP_HIGHLIGHT_COLOR,
  DEFAULT_TIPTAP_TEXT_COLOR,
  getTiptapDynamicValues,
} from './palette';
import {tiptapEditorContentRecipe} from './styles';
import {TiptapEditorProps, ToolbarMenuItem} from './types';
import {cx, mergeStyles} from './utils';
import {useTiptapTranslation} from './labels';

export const TiptapEditor = forwardRef<HTMLDivElement, TiptapEditorProps>(function TiptapEditor({
  content = DEFAULT_TIPTAP_CONTENT,
  editable = true,
  viewOnly = false,
  autofocus = false,
  placeholder,
  minHeight,
  theme,
  defaultTheme,
  onThemeChange,
  editor: externalEditor,
  onChange,
  onImageUpload,
  editorContentProps,
  contentClassName,
  contentStyle,
  disableDefaultMargin,
  experimentalStyle = false,
  applyDensity: propApplyDensity,
  labels: labelOverrides,
  className,
  style,
  ...props
}: TiptapEditorProps, forwardedRef) {
  const {t} = useTiptapTranslation(labelOverrides);
  const applyDensity = Boolean(propApplyDensity);
  const editorErrorMessages = {
    imageUploadMaxCount: t('errors.imageUploadMaxCount', {max: TIPTAP_UPLOAD_LIMIT}),
    imageFileOnly: t('errors.imageFileOnly'),
    imageMaxFileSize: t('errors.imageMaxFileSize', {
      max: TIPTAP_MAX_IMAGE_FILE_SIZE / 1024 / 1024,
    }),
    imageReadFailed: t('errors.imageReadFailed'),
    imageUploadFailed: t('errors.imageUploadFailed'),
  };
  const editorEditable = editable && !viewOnly;
  const {
    rootRef,
    floatingElementRef,
    floatingStyle: floatingThemeButtonStyle,
  } = useFixedInEditorArea(viewOnly);

  const {
    editor,
    editorState,
    fileInputRef,
    portalContainer,
    setPortalContainer,
    isMobile,
    mobileView,
    setMobileView,
    linkInputValue,
    setLinkInputValue,
    uploading,
    uploadError,
    resolvedTheme,
    commands,
  } = useTiptapEditor({
    content,
    editor: externalEditor,
    editable: editorEditable,
    autofocus,
    theme,
    defaultTheme,
    onThemeChange,
    onChange,
    onImageUpload,
    errorMessages: editorErrorMessages,
  });

  const isDisabled = !editor || !editorEditable || !editorState.canEdit;
  const shouldRenderToolbar = !viewOnly;
  const themeToggleLabel = t(
    resolvedTheme === 'dark' ? 'theme.switchToLight' : 'theme.switchToDark',
  );
  const themeToggleIcon =
    resolvedTheme === 'dark' ? <SunIcon aria-hidden="true" /> : <MoonStarIcon aria-hidden="true" />;
  const fallbackCalloutBackgroundColor =
    resolvedTheme === 'light'
      ? DEFAULT_TIPTAP_LIGHT_CALLOUT_BACKGROUND_COLOR
      : DEFAULT_TIPTAP_DARK_CALLOUT_BACKGROUND_COLOR;
  const resolvedMinHeight =
    minHeight ?? (applyDensity ? DEFAULT_TIPTAP_DENSITY_MIN_HEIGHT : DEFAULT_TIPTAP_MIN_HEIGHT);
  const handleRootRef = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef, rootRef],
  );
  const resolvedPlaceholder = placeholder ?? t('placeholder');
  const linkControlsLabels = {
    url: t('link.url'),
    apply: t('link.apply'),
    remove: t('link.remove'),
  };
  const {
    className: editorContentClassName,
    style: editorContentStyle,
    ...resolvedEditorContentProps
  } = editorContentProps ?? {};

  const headingItems: ToolbarMenuItem[] = [
    {
      key: 'paragraph',
      label: t('blocks.paragraph'),
      active: editorState.headingLevel === null,
      disabled: isDisabled,
      onSelect: commands.setParagraph,
    },
    ...TIPTAP_HEADING_LEVELS.map<ToolbarMenuItem>((level) => ({
      key: `heading-${level}`,
      label: t('blocks.headingLevel', {level}),
      active: editorState.headingLevel === level,
      disabled: isDisabled,
      onSelect: () => commands.toggleHeading(level),
    })),
  ];
  const listItems: ToolbarMenuItem[] = [
    {
      key: 'bullet-list',
      label: t('lists.bullet'),
      icon: <ListIcon aria-hidden="true" />,
      active: editorState.listType === 'bullet',
      disabled: isDisabled,
      onSelect: () => commands.toggleList('bullet'),
    },
    {
      key: 'ordered-list',
      label: t('lists.ordered'),
      icon: <ListOrderedIcon aria-hidden="true" />,
      active: editorState.listType === 'ordered',
      disabled: isDisabled,
      onSelect: () => commands.toggleList('ordered'),
    },
    {
      key: 'task-list',
      label: t('lists.task'),
      icon: <ListTodoIcon aria-hidden="true" />,
      active: editorState.listType === 'task',
      disabled: isDisabled,
      onSelect: () => commands.toggleList('task'),
    },
  ];
  const codeBlockLanguageItems: ToolbarMenuItem[] = TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS.map(
    ({value}) => ({
      key: value || 'plain-text',
      label: t(`codeLanguages.${getCodeBlockLanguageTranslationKey(value)}`),
      active: editorState.codeBlockLanguage === value,
      disabled: isDisabled,
      onSelect: () => commands.setCodeBlockLanguage(value),
    }),
  );
  const tableActionDisabled = isDisabled || !editorState.isTableActive;
  const tableItems: ToolbarMenuItem[] = [
    {
      key: 'insert-table',
      label: t('table.insert'),
      icon: <TableIcon aria-hidden="true" />,
      disabled: isDisabled,
      onSelect: () => commands.runTableAction('insertTable'),
    },
    {
      key: 'add-column-before',
      label: t('table.addColumnBefore'),
      icon: <AddColumnBeforeIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('addColumnBefore'),
    },
    {
      key: 'add-column-after',
      label: t('table.addColumnAfter'),
      icon: <AddColumnAfterIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('addColumnAfter'),
    },
    {
      key: 'delete-column',
      label: t('table.deleteColumn'),
      icon: <DeleteColumnIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('deleteColumn'),
    },
    {
      key: 'add-row-before',
      label: t('table.addRowBefore'),
      icon: <AddRowBeforeIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('addRowBefore'),
    },
    {
      key: 'add-row-after',
      label: t('table.addRowAfter'),
      icon: <AddRowAfterIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('addRowAfter'),
    },
    {
      key: 'delete-row',
      label: t('table.deleteRow'),
      icon: <DeleteRowIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('deleteRow'),
    },
    {
      key: 'toggle-header-row',
      label: t('table.toggleHeaderRow'),
      icon: <HeaderRowIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('toggleHeaderRow'),
    },
    {
      key: 'toggle-header-column',
      label: t('table.toggleHeaderColumn'),
      icon: <HeaderColumnIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('toggleHeaderColumn'),
    },
    {
      key: 'merge-or-split',
      label: t('table.mergeOrSplit'),
      icon: <MergeCellsIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('mergeOrSplit'),
    },
    {
      key: 'delete-table',
      label: t('table.deleteTable'),
      icon: <DeleteTableIcon aria-hidden="true" />,
      disabled: tableActionDisabled,
      onSelect: () => commands.runTableAction('deleteTable'),
    },
  ];

  const handleLinkInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    setLinkInputValue(event.currentTarget.value);
  };

  const handleContentPasteCapture = (event: ClipboardEvent<HTMLDivElement>) => {
    if (!commands.handleImageFiles(event.clipboardData.files)) return;
    event.preventDefault();
  };

  const handleContentDropCapture = (event: DragEvent<HTMLDivElement>) => {
    if (!commands.handleImageFiles(event.dataTransfer.files)) return;
    event.preventDefault();
  };

  const handleContentBoxClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element | null)?.closest('a')) return;
    commands.focusEditor();
  };

  return (
    <div
      ref={handleRootRef}
      className={cx(rootCn, className)}
      data-theme={resolvedTheme}
      style={mergeStyles(
        getTiptapDynamicValues(resolvedTheme),
        {'--tiptap-min-height': resolvedMinHeight} as CSSProperties,
        style,
      )}
      {...props}
    >
      {shouldRenderToolbar ? (
        <div
          className={toolbarCn(applyDensity)}
          role="toolbar"
          aria-label={t('toolbar.ariaLabel')}
        >
          {isMobile && mobileView !== 'main' ? (
            <MobileSubToolbar
              applyDensity={applyDensity}
              labels={{
                back: t('link.back'),
                title: t('marks.link'),
                linkControls: linkControlsLabels,
              }}
              linkValue={linkInputValue}
              disabled={isDisabled}
              onBack={() => setMobileView('main')}
              onLinkChange={handleLinkInputChange}
              onApplyLink={commands.applyLink}
              onUnsetLink={commands.unsetLink}
            />
          ) : (
            <>
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.history')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('history.undo')}
                  icon={<Undo2Icon aria-hidden="true" />}
                  disabled={isDisabled || !editorState.canUndo}
                  onClick={commands.undo}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('history.redo')}
                  icon={<Redo2Icon aria-hidden="true" />}
                  disabled={isDisabled || !editorState.canRedo}
                  onClick={commands.redo}
                />
              </div>
              <ToolbarSeparator applyDensity={applyDensity} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.blockFormatting')}
              >
                <ToolbarDropdown
                  applyDensity={applyDensity}
                  label={t('blocks.heading')}
                  icon={<HeadingIcon aria-hidden="true" />}
                  active={editorState.headingLevel !== null}
                  disabled={isDisabled}
                  items={headingItems}
                  portalContainer={portalContainer}
                  onOpen={commands.rememberSelection}
                />
                <ToolbarDropdown
                  applyDensity={applyDensity}
                  label={t('blocks.list')}
                  icon={<ListIcon aria-hidden="true" />}
                  active={editorState.listType !== null}
                  disabled={isDisabled}
                  items={listItems}
                  portalContainer={portalContainer}
                  onOpen={commands.rememberSelection}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('blocks.blockquote')}
                  icon={<BlockquoteIcon aria-hidden="true" />}
                  active={editor?.isActive('blockquote')}
                  disabled={isDisabled}
                  onClick={commands.toggleBlockquote}
                />
                <CalloutToolbarButton
                  label={t('customBlocks.callout')}
                  borderColorInputLabel={t('customBlocks.calloutBorderColor')}
                  borderColorCompactLabel={t('customBlocks.calloutBorderColorShort')}
                  backgroundColorInputLabel={t('customBlocks.calloutBackgroundColor')}
                  backgroundColorCompactLabel={t('customBlocks.calloutBackgroundColorShort')}
                  borderWidthLabel={t('customBlocks.calloutBorderWidth')}
                  borderWidthCompactLabel={t('customBlocks.calloutBorderWidthShort')}
                  icon={
                    <ColorIndicatorIcon
                      color={editorState.calloutBorderColor}
                      applyDensity={applyDensity}
                    >
                      <CalloutIcon aria-hidden="true" />
                    </ColorIndicatorIcon>
                  }
                  active={editorState.customBlockType === 'callout'}
                  unsetVisible={editorState.customBlockType === 'callout'}
                  applyDensity={applyDensity}
                  borderColor={editorState.calloutBorderColor}
                  fallbackBorderColor={DEFAULT_TIPTAP_CALLOUT_BORDER_COLOR}
                  backgroundColor={editorState.calloutBackgroundColor}
                  fallbackBackgroundColor={fallbackCalloutBackgroundColor}
                  borderWidth={editorState.calloutBorderWidth}
                  fallbackBorderWidth={DEFAULT_TIPTAP_CALLOUT_BORDER_WIDTH}
                  borderWidthOptions={TIPTAP_CALLOUT_BORDER_WIDTH_OPTIONS}
                  disabled={isDisabled}
                  portalContainer={portalContainer}
                  unsetLabel={t('customBlocks.unsetCallout')}
                  onRememberSelection={commands.rememberSelection}
                  onBorderColorInput={commands.setCalloutBorderColor}
                  onBackgroundColorInput={commands.setCalloutBackgroundColor}
                  onBorderWidthSelect={commands.setCalloutBorderWidth}
                  onUnset={commands.unsetCallout}
                />
                <ToolbarDropdown
                  applyDensity={applyDensity}
                  label={t('blocks.codeBlock')}
                  icon={<CodeBlockIcon aria-hidden="true" />}
                  active={editor?.isActive('codeBlock')}
                  disabled={isDisabled}
                  items={codeBlockLanguageItems}
                  portalContainer={portalContainer}
                  onOpen={commands.rememberSelection}
                  onClick={commands.toggleCodeBlock}
                />
              </div>
              <ToolbarSeparator applyDensity={applyDensity} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.marks')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.bold')}
                  icon={<BoldIcon aria-hidden="true" />}
                  active={editorState.marks.bold}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('bold')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.italic')}
                  icon={<ItalicIcon aria-hidden="true" />}
                  active={editorState.marks.italic}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('italic')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.strike')}
                  icon={<StrikeIcon aria-hidden="true" />}
                  active={editorState.marks.strike}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('strike')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.inlineCode')}
                  icon={<Code2Icon aria-hidden="true" />}
                  active={editorState.marks.code}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('code')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.underline')}
                  icon={<UnderlineIcon aria-hidden="true" />}
                  active={editorState.marks.underline}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('underline')}
                />
                <ColorToolbarButton
                  label={t('marks.textColor')}
                  icon={<TextColorIcon color={editorState.textColor} applyDensity={applyDensity} />}
                  active={Boolean(editorState.textColor)}
                  applyDensity={applyDensity}
                  color={editorState.textColor}
                  fallbackColor={DEFAULT_TIPTAP_TEXT_COLOR}
                  disabled={isDisabled}
                  unsetLabel={t('marks.unsetTextColor')}
                  onRememberSelection={commands.rememberSelection}
                  onColorInput={commands.setTextColor}
                  onUnset={commands.unsetTextColor}
                />
                <ColorToolbarButton
                  label={t('marks.highlight')}
                  icon={
                    <HighlightColorIcon
                      color={editorState.highlightColor}
                      applyDensity={applyDensity}
                    />
                  }
                  active={editorState.marks.highlight}
                  applyDensity={applyDensity}
                  color={editorState.highlightColor}
                  fallbackColor={DEFAULT_TIPTAP_HIGHLIGHT_COLOR}
                  disabled={isDisabled}
                  unsetLabel={t('marks.unsetHighlight')}
                  onRememberSelection={commands.rememberSelection}
                  onColorInput={commands.setHighlight}
                  onUnset={commands.unsetHighlight}
                />
                {isMobile ? (
                  <ToolbarButton
                    applyDensity={applyDensity}
                    label={t('marks.link')}
                    icon={<LinkIcon aria-hidden="true" />}
                    active={Boolean(editorState.linkHref)}
                    disabled={isDisabled}
                    onClick={commands.openLinkEditor}
                  />
                ) : (
                  <LinkPopover
                    label={t('marks.link')}
                    linkControlsLabels={linkControlsLabels}
                    applyDensity={applyDensity}
                    active={Boolean(editorState.linkHref)}
                    value={linkInputValue}
                    disabled={isDisabled}
                    portalContainer={portalContainer}
                    onOpen={commands.openLinkEditor}
                    onChange={handleLinkInputChange}
                    onApply={commands.applyLink}
                    onUnset={commands.unsetLink}
                  />
                )}
              </div>
              <ToolbarSeparator applyDensity={applyDensity} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.scriptMarks')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.superscript')}
                  icon={<SuperscriptIcon aria-hidden="true" />}
                  active={editorState.marks.superscript}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('superscript')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('marks.subscript')}
                  icon={<SubscriptIcon aria-hidden="true" />}
                  active={editorState.marks.subscript}
                  disabled={isDisabled}
                  onClick={() => commands.toggleMark('subscript')}
                />
              </div>
              <ToolbarSeparator applyDensity={applyDensity} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.alignment')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('align.left')}
                  icon={<AlignLeftIcon aria-hidden="true" />}
                  active={editorState.alignment === 'left'}
                  disabled={isDisabled}
                  onClick={() => commands.setTextAlign('left')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('align.center')}
                  icon={<AlignCenterIcon aria-hidden="true" />}
                  active={editorState.alignment === 'center'}
                  disabled={isDisabled}
                  onClick={() => commands.setTextAlign('center')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('align.right')}
                  icon={<AlignRightIcon aria-hidden="true" />}
                  active={editorState.alignment === 'right'}
                  disabled={isDisabled}
                  onClick={() => commands.setTextAlign('right')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('align.justify')}
                  icon={<AlignJustifyIcon aria-hidden="true" />}
                  active={editorState.alignment === 'justify'}
                  disabled={isDisabled}
                  onClick={() => commands.setTextAlign('justify')}
                />
              </div>
              <ToolbarSeparator applyDensity={applyDensity} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.insert')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={uploading ? t('insert.uploadingImage') : t('insert.addImage')}
                  icon={<ImagePlusIcon aria-hidden="true" />}
                  disabled={isDisabled || uploading}
                  onClick={commands.openImagePicker}
                />
                <ToolbarDropdown
                  applyDensity={applyDensity}
                  label={t('table.label')}
                  icon={<TableIcon aria-hidden="true" />}
                  active={editorState.isTableActive}
                  disabled={isDisabled}
                  items={tableItems}
                  portalContainer={portalContainer}
                  onOpen={commands.rememberSelection}
                  onClick={() => commands.runTableAction('insertTable')}
                />
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={t('insert.horizontalRule')}
                  icon={<BanIcon aria-hidden="true" />}
                  disabled={isDisabled}
                  onClick={commands.insertHorizontalRule}
                />
              </div>
              <div className={toolbarSpacerCn(applyDensity)} />
              <div
                className={toolbarGroupCn(applyDensity)}
                role="group"
                aria-label={t('groups.theme')}
              >
                <ToolbarButton
                  applyDensity={applyDensity}
                  label={themeToggleLabel}
                  icon={themeToggleIcon}
                  onClick={commands.toggleTheme}
                />
              </div>
            </>
          )}
        </div>
      ) : null}
      {viewOnly ? (
        <div
          ref={floatingElementRef}
          className={floatingThemeButtonCn}
          style={floatingThemeButtonStyle}
        >
          <ToolbarButton
            className={floatingThemeToggleCn}
            applyDensity={applyDensity}
            label={themeToggleLabel}
            icon={themeToggleIcon}
            onClick={commands.toggleTheme}
          />
        </div>
      ) : null}

      {uploadError ? <p className={uploadErrorCn(applyDensity)}>{uploadError}</p> : null}

      <div
        className={contentBoxCn}
        onClick={handleContentBoxClick}
        onPasteCapture={handleContentPasteCapture}
        onDropCapture={handleContentDropCapture}
      >
        <EditorContent
          editor={editor}
          className={cx(
            tiptapEditorContentRecipe({
              disableDefaultMargin,
              density: applyDensity,
              experimentalStyle,
            }),
            contentClassName,
            editorContentClassName,
          )}
          style={{...contentStyle, ...editorContentStyle}}
          {...resolvedEditorContentProps}
          data-tiptap-editable={editorState.canEdit ? 'true' : 'false'}
        />
        {!editorState.isLoading && editorState.isEmpty ? (
          <div className={placeholderCn(applyDensity)}>{resolvedPlaceholder}</div>
        ) : null}
      </div>

      <input
        ref={fileInputRef}
        className={fileInputCn}
        type="file"
        accept={TIPTAP_ACCEPTED_IMAGE_TYPE}
        multiple
        onChange={commands.handleImageInputChange}
        tabIndex={-1}
        aria-hidden="true"
      />
      <div ref={setPortalContainer} className={portalHostCn} />
    </div>
  );
});

TiptapEditor.displayName = 'TiptapEditor';

export default TiptapEditor;

function getCodeBlockLanguageTranslationKey(value: string) {
  return value || 'plaintext';
}

const rootCn = 'tiptap-editor-root';

const toolbarCn = (applyDensity?: boolean) => cx('tiptap-editor-toolbar', applyDensity ? 'tiptap-editor-toolbar--density' : '');

const toolbarGroupCn = (applyDensity?: boolean) => cx('tiptap-editor-toolbar-group', applyDensity ? 'tiptap-editor-toolbar-group--density' : '');

const toolbarSpacerCn = (applyDensity?: boolean) => cx('tiptap-editor-toolbar-spacer', applyDensity ? 'tiptap-editor-toolbar-spacer--density' : '');

const floatingThemeButtonCn = 'tiptap-editor-floating-theme-button';

const floatingThemeToggleCn = 'tiptap-editor-floating-theme-toggle';

const uploadErrorCn = (applyDensity?: boolean) => cx('tiptap-editor-upload-error', applyDensity ? 'tiptap-editor-upload-error--density' : '');

const contentBoxCn = 'tiptap-editor-content-box';

const placeholderCn = (applyDensity?: boolean) => cx('tiptap-editor-placeholder', applyDensity ? 'tiptap-editor-placeholder--density' : '');

const fileInputCn = 'tiptap-editor-file-input';

const portalHostCn = 'tiptap-editor-portal-host';
