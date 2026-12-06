import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  Bars2Icon,
  Bars3BottomLeftIcon,
  Bars3BottomRightIcon,
  Bars3Icon,
  Bars4Icon,
  ChatBubbleBottomCenterTextIcon,
  ChevronDownIcon,
  CodeBracketIcon,
  LinkIcon,
  ListBulletIcon,
  PencilSquareIcon
} from '@heroicons/react/20/solid'
import { PaperAirplaneIcon, TrashIcon } from '@heroicons/react/24/outline'
import {
  $createCodeNode,
  $isCodeNode,
  getDefaultCodeLanguage
} from '@lexical/code'
import { getCodeLanguages } from '@lexical/code-prism'
import { HistoryExtension } from '@lexical/history'
import { $isLinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link'
import {
  $isListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  ListNode,
  REMOVE_LIST_COMMAND
} from '@lexical/list'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { useExtensionSignalValue } from '@lexical/react/useExtensionSignalValue'
import {
  $createHeadingNode,
  $createQuoteNode,
  $isHeadingNode
} from '@lexical/rich-text'
import {
  $isAtNodeEnd,
  $isParentElementRTL,
  $setBlocksType
} from '@lexical/selection'
import { $getNearestNodeOfType, mergeRegister } from '@lexical/utils'
import { clsx } from 'clsx'
import DOMPurify from 'dompurify'
import {
  $createParagraphNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  LexicalEditor,
  REDO_COMMAND,
  RangeSelection,
  SELECTION_CHANGE_COMMAND,
  UNDO_COMMAND
} from 'lexical'
import {
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'

import Bars3BottomCenterIcon from 'components/inputs/icons/Bars3BottomCenterIcon'
import BoldIcon from 'components/inputs/icons/BoldIcon'
import ItalicIcon from 'components/inputs/icons/ItalicIcon'
import ListNumberIcon from 'components/inputs/icons/ListNumberIcon'
import StrikeThroughIcon from 'components/inputs/icons/StrikeThrough'
import UnderlineIcon from 'components/inputs/icons/Underline'

const LowPriority = 1

const supportedBlockTypes = new Set([
  'paragraph',
  'quote',
  'code',
  'h1',
  'h2',
  'ul',
  'ol'
])

const blockTypeToBlockName = {
  code: 'Code Block',
  h1: 'Large Heading',
  h2: 'Small Heading',
  h3: 'Heading',
  h4: 'Heading',
  h5: 'Heading',
  ol: 'Numbered List',
  paragraph: 'Normal',
  quote: 'Quote',
  ul: 'Bulleted List'
}

const blockTypeToIcon = {
  code: <CodeBracketIcon />,
  h1: <Bars2Icon />,
  h2: <Bars3Icon />,
  h3: <Bars4Icon />,
  h4: <Bars4Icon />,
  h5: <Bars4Icon />,
  ol: <ListNumberIcon />,
  paragraph: <Bars4Icon />,
  quote: <ChatBubbleBottomCenterTextIcon />,
  ul: <ListBulletIcon />
}

type BlockType = 'code' | 'h1' | 'h2' | 'ol' | 'paragraph' | 'quote' | 'ul'

function Divider() {
  return <div className="mx-2 my-1 w-px bg-neutral-200 dark:bg-neutral-600" />
}

function positionEditorElement(editor: HTMLDivElement, rect: DOMRect | null) {
  if (rect === null) {
    editor.style.opacity = '0'
    editor.style.top = '-1000px'
    editor.style.left = '-1000px'
  } else {
    editor.style.opacity = '1'
    editor.style.top = `${(rect.top + rect.height + window.scrollY + 10).toString()}px`
    editor.style.left = `${(
      rect.left +
      window.scrollX -
      editor.offsetWidth / 2 +
      rect.width / 2
    ).toString()}px`
  }
}

function FloatingLinkEditor({ editor }: { editor: LexicalEditor }) {
  const editorRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const mouseDownRef = useRef(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [isEditMode, setEditMode] = useState(false)
  const [lastSelection, setLastSelection] =
    useState<ReturnType<typeof $getSelection>>(null)

  const updateLinkEditor = useCallback(() => {
    const selection = $getSelection()
    if ($isRangeSelection(selection)) {
      const node = getSelectedNode(selection)
      const parent = node.getParent()
      if ($isLinkNode(parent)) {
        setLinkUrl(parent.getURL())
      } else if ($isLinkNode(node)) {
        setLinkUrl(node.getURL())
      } else {
        setLinkUrl('')
      }
    }
    const editorElem = editorRef.current
    const nativeSelection = window.getSelection()
    const activeElement = document.activeElement

    if (editorElem === null) {
      return
    }
    if (nativeSelection === null) {
      return
    }

    const rootElement = editor.getRootElement()
    if (
      selection !== null &&
      !nativeSelection.isCollapsed &&
      rootElement?.contains(nativeSelection.anchorNode)
    ) {
      const domRange = nativeSelection.getRangeAt(0)
      let rect
      if (nativeSelection.anchorNode === rootElement) {
        let inner: Element = rootElement
        while (inner.firstElementChild !== null) {
          inner = inner.firstElementChild
        }
        rect = inner.getBoundingClientRect()
      } else {
        rect = domRange.getBoundingClientRect()
      }

      if (!mouseDownRef.current) {
        positionEditorElement(editorElem, rect)
      }
      setLastSelection(selection)
    } else if (!activeElement?.className.includes('link-input')) {
      positionEditorElement(editorElem, null)
      setLastSelection(null)
      setEditMode(false)
      setLinkUrl('')
    }

    return true
  }, [editor])

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          updateLinkEditor()
        })
      }),

      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        () => {
          updateLinkEditor()
          return true
        },
        LowPriority
      )
    )
  }, [editor, updateLinkEditor])

  useEffect(() => {
    editor.getEditorState().read(() => {
      updateLinkEditor()
    })
  }, [editor, updateLinkEditor])

  useEffect(() => {
    if (isEditMode && inputRef.current) {
      const input = inputRef.current
      input.focus()
    }
  }, [isEditMode])

  return (
    <div
      ref={editorRef}
      className="absolute z-50 -mt-1.5 w-full max-w-75 rounded-md bg-white p-2 opacity-0 shadow-2xs transition-opacity duration-300"
    >
      {isEditMode ? (
        <input
          ref={inputRef}
          className="link-input block w-full outline-hidden"
          value={linkUrl}
          onChange={(event) => {
            setLinkUrl(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              if (lastSelection !== null) {
                if (linkUrl !== '') {
                  editor.dispatchCommand(TOGGLE_LINK_COMMAND, linkUrl)
                }
                setEditMode(false)
              }
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setEditMode(false)
            }
          }}
        />
      ) : (
        <div className="link-input block w-full">
          <a
            href={DOMPurify.sanitize(linkUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="mr-4 block overflow-hidden whitespace-nowrap text-blue-600 no-underline hover:underline"
          >
            {linkUrl}
          </a>
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events */}
          <div
            className="absolute inset-y-0 right-0 flex cursor-pointer items-center justify-center px-2"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="button"
            tabIndex={0}
            onMouseDown={(event) => {
              event.preventDefault()
            }}
            onClick={() => {
              setEditMode(true)
            }}
          >
            <PencilSquareIcon className="size-4 text-neutral-500" />
          </div>
        </div>
      )}
    </div>
  )
}

interface SelectProps {
  onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void
  className: string
  options: string[]
  value: string
}

function Select({ onChange, className, options, value }: SelectProps) {
  return (
    <select className={className} onChange={onChange} value={value}>
      {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
      <option hidden={true} value="" />
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  )
}

function getSelectedNode(selection: RangeSelection) {
  const anchor = selection.anchor
  const focus = selection.focus
  const anchorNode = selection.anchor.getNode()
  const focusNode = selection.focus.getNode()
  if (anchorNode === focusNode) {
    return anchorNode
  }
  // Lexical types selection points as the structural PointType, but they are
  // always Point instances at runtime, which is what $isAtNodeEnd expects.
  const isBackward = selection.isBackward()
  if (isBackward) {
    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
    return $isAtNodeEnd(focus) ? anchorNode : focusNode
  }
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
  return $isAtNodeEnd(anchor) ? focusNode : anchorNode
}

interface BlockOptionsDropdownListProps {
  editor: LexicalEditor
  blockType: string
  toolbarRef: React.RefObject<HTMLDivElement | null>
  setShowBlockOptionsDropDown: (show: boolean) => void
}

function BlockOptionsDropdownList({
  editor,
  blockType,
  toolbarRef,
  setShowBlockOptionsDropDown
}: BlockOptionsDropdownListProps) {
  const dropDownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const toolbar = toolbarRef.current
    const dropDown = dropDownRef.current

    if (toolbar !== null && dropDown !== null) {
      const { left } = toolbar.getBoundingClientRect()
      dropDown.style.bottom = `120px`
      dropDown.style.left = `${(left + 112).toString()}px`
    }
  }, [dropDownRef, toolbarRef])

  useEffect(() => {
    const dropDown = dropDownRef.current
    const toolbar = toolbarRef.current

    if (dropDown !== null && toolbar !== null) {
      const handle = (event: MouseEvent) => {
        const target = event.target

        if (
          !dropDown.contains(target as Node) &&
          !toolbar.contains(target as Node)
        ) {
          setShowBlockOptionsDropDown(false)
        }
      }
      document.addEventListener('click', handle)

      return () => {
        document.removeEventListener('click', handle)
      }
    }
  }, [dropDownRef, setShowBlockOptionsDropDown, toolbarRef])

  const formatParagraph = () => {
    if (blockType !== 'paragraph') {
      editor.update(() => {
        const selection = $getSelection()

        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createParagraphNode())
        }
      })
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatLargeHeading = () => {
    if (blockType !== 'h1') {
      editor.update(() => {
        const selection = $getSelection()

        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createHeadingNode('h1'))
        }
      })
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatSmallHeading = () => {
    if (blockType !== 'h2') {
      editor.update(() => {
        const selection = $getSelection()

        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createHeadingNode('h2'))
        }
      })
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatBulletList = () => {
    if (blockType !== 'ul') {
      editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND)
    } else {
      editor.dispatchCommand(REMOVE_LIST_COMMAND)
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatNumberedList = () => {
    if (blockType !== 'ol') {
      editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND)
    } else {
      editor.dispatchCommand(REMOVE_LIST_COMMAND)
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatQuote = () => {
    if (blockType !== 'quote') {
      editor.update(() => {
        const selection = $getSelection()

        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createQuoteNode())
        }
      })
    }
    setShowBlockOptionsDropDown(false)
  }

  const formatCode = () => {
    if (blockType !== 'code') {
      editor.update(() => {
        const selection = $getSelection()

        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createCodeNode())
        }
      })
    }
    setShowBlockOptionsDropDown(false)
  }

  const blockTypeList: [string, string, () => void, ReactElement][] = [
    ['paragraph', 'Normal', formatParagraph, <Bars4Icon key="paragraph" />],
    [
      'large-heading',
      'Large Heading',
      formatLargeHeading,
      <Bars2Icon key="large-heading" />
    ],
    [
      'small-heading',
      'Small Heading',
      formatSmallHeading,
      <Bars3Icon key="small-heading" />
    ],
    [
      'bullet-list',
      'Bullet List',
      formatBulletList,
      <ListBulletIcon key="bullet-list" />
    ],
    [
      'numbered-list',
      'Numbered List',
      formatNumberedList,
      <ListNumberIcon key="numbered-list" />
    ],
    [
      'quote',
      'Quote',
      formatQuote,
      <ChatBubbleBottomCenterTextIcon key="quote" />
    ],
    ['code', 'Code', formatCode, <CodeBracketIcon key="code" />]
  ]

  return (
    <div
      className="absolute z-10 block min-h-10 min-w-32 cursor-pointer rounded-md bg-white text-slate-800 shadow-md dark:bg-neutral-600 dark:text-slate-200"
      ref={dropDownRef}
    >
      {blockTypeList.map(([blockClass, blockName, format, element]) => {
        return (
          <button
            key={blockClass}
            className="flex min-w-32 shrink-0 flex-row content-center rounded-md p-2 hover:bg-neutral-200 dark:hover:bg-neutral-500"
            onClick={format}
          >
            <span className="mr-2 size-4 self-center">{element}</span>
            <span className="flex w-48 flex-1 leading-5">{blockName}</span>
          </button>
        )
      })}
    </div>
  )
}

interface ToolbarPluginProps {
  handleSend: () => void
  handleDelete: () => void
}

export default function ToolbarPlugin(props: ToolbarPluginProps) {
  const [editor] = useLexicalComposerContext()
  const toolbarRef = useRef(null)
  const canUndo = useExtensionSignalValue(HistoryExtension, 'canUndo')
  const canRedo = useExtensionSignalValue(HistoryExtension, 'canRedo')
  const [blockType, setBlockType] = useState('paragraph')
  const [selectedElementKey, setSelectedElementKey] = useState<string | null>(
    null
  )
  const [showBlockOptionsDropDown, setShowBlockOptionsDropDown] =
    useState(false)
  const [codeLanguage, setCodeLanguage] = useState('')
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [isRTL, setIsRTL] = useState(false)
  const [isLink, setIsLink] = useState(false)
  const [isBold, setIsBold] = useState(false)
  const [isItalic, setIsItalic] = useState(false)
  const [isUnderline, setIsUnderline] = useState(false)
  const [isStrikethrough, setIsStrikethrough] = useState(false)
  const [isCode, setIsCode] = useState(false)

  const updateToolbar = useCallback(() => {
    const selection = $getSelection()
    if ($isRangeSelection(selection)) {
      const anchorNode = selection.anchor.getNode()
      const element =
        anchorNode.getKey() === 'root'
          ? anchorNode
          : anchorNode.getTopLevelElementOrThrow()
      const elementKey = element.getKey()
      const elementDOM = editor.getElementByKey(elementKey)
      if (elementDOM !== null) {
        setSelectedElementKey(elementKey)
        if ($isListNode(element)) {
          const parentList = $getNearestNodeOfType(anchorNode, ListNode)
          const type = parentList ? parentList.getTag() : element.getTag()
          setBlockType(type)
        } else {
          const type = $isHeadingNode(element)
            ? element.getTag()
            : element.getType()
          setBlockType(type)
          if ($isCodeNode(element)) {
            setCodeLanguage(element.getLanguage() ?? getDefaultCodeLanguage())
          }
        }
      }
      // Update text format
      setIsBold(selection.hasFormat('bold'))
      setIsItalic(selection.hasFormat('italic'))
      setIsUnderline(selection.hasFormat('underline'))
      setIsStrikethrough(selection.hasFormat('strikethrough'))
      setIsCode(selection.hasFormat('code'))
      setIsRTL($isParentElementRTL(selection))

      // Update links
      const node = getSelectedNode(selection)
      const parent = node.getParent()
      if ($isLinkNode(parent) || $isLinkNode(node)) {
        setIsLink(true)
      } else {
        setIsLink(false)
      }
    }
  }, [editor])

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        // {editor} is required: updateToolbar calls $isParentElementRTL, which
        // needs an active editor to resolve computed styles.
        editorState.read(
          () => {
            updateToolbar()
          },
          { editor }
        )
      }),
      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        (_payload, newEditor) => {
          updateToolbar()
          return false
        },
        LowPriority
      )
    )
  }, [editor, updateToolbar])

  const codeLanguges = useMemo(() => getCodeLanguages(), [])
  const onCodeLanguageSelect = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      editor.update(() => {
        if (selectedElementKey !== null) {
          const node = $getNodeByKey(selectedElementKey)
          if ($isCodeNode(node)) {
            node.setLanguage(e.target.value)
          }
        }
      })
    },
    [editor, selectedElementKey]
  )

  const insertLink = useCallback(() => {
    if (!isLink) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, 'https://')
    } else {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null)
    }
  }, [editor, isLink])

  return (
    <div
      className="toolbar -mx-2 mt-2 flex rounded-b bg-white p-1 text-neutral-700 md:rounded-b-md dark:bg-neutral-700 dark:text-neutral-200"
      ref={toolbarRef}
    >
      <button
        onClick={() => {
          props.handleSend()
        }}
        className="inline-flex cursor-pointer items-center space-x-2 rounded-md border-0 bg-blue-200 pr-4 pl-5 text-black"
        aria-label="Send"
      >
        <span>Send</span>
        <span>
          <PaperAirplaneIcon className="size-4 self-center" />
        </span>
      </button>

      <Divider />

      <button
        disabled={!canUndo}
        onClick={() => {
          editor.dispatchCommand(UNDO_COMMAND)
        }}
        className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-neutral-600"
        aria-label="Undo"
      >
        <ArrowUturnLeftIcon className="size-4 self-center" />
      </button>
      <button
        disabled={!canRedo}
        onClick={() => {
          editor.dispatchCommand(REDO_COMMAND)
        }}
        className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-40 dark:enabled:hover:bg-neutral-600"
        aria-label="Redo"
      >
        <ArrowUturnRightIcon className="size-4 self-center" />
      </button>
      <Divider />
      {supportedBlockTypes.has(blockType) && (
        <>
          <button
            className="block-controls flex w-36 cursor-pointer items-center rounded-md px-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600"
            onClick={() => {
              setShowBlockOptionsDropDown(!showBlockOptionsDropDown)
            }}
            aria-label="Formatting Options"
          >
            <span className="size-4">
              {blockTypeToIcon[blockType as BlockType]}
            </span>
            <span className="ml-2 h-5 w-16 flex-1 text-left text-sm/5 text-inherit">
              {blockTypeToBlockName[blockType as BlockType]}
            </span>
            <ChevronDownIcon className="size-4" />
          </button>
          {showBlockOptionsDropDown &&
            createPortal(
              <BlockOptionsDropdownList
                editor={editor}
                blockType={blockType}
                toolbarRef={toolbarRef}
                setShowBlockOptionsDropDown={setShowBlockOptionsDropDown}
              />,
              document.body
            )}
          <Divider />
        </>
      )}
      {blockType === 'code' ? (
        <span className="flex">
          <Select
            className="w-32 cursor-pointer rounded-md bg-transparent p-2 align-middle text-sm text-neutral-500 capitalize outline-hidden select-none dark:text-neutral-200 dark:hover:bg-neutral-600"
            onChange={onCodeLanguageSelect}
            options={codeLanguges}
            value={codeLanguage}
          />
          <ChevronDownIcon className="-ml-5 size-4 self-center" />
        </span>
      ) : (
        <>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'bold')
            }}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isBold && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Format Bold"
          >
            <BoldIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'italic')
            }}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isItalic && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Format Italics"
          >
            <ItalicIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'underline')
            }}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isUnderline && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Format Underline"
          >
            <UnderlineIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'strikethrough')
            }}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isStrikethrough && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Format Strikethrough"
          >
            <StrikeThroughIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_TEXT_COMMAND, 'code')
            }}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isCode && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Insert Code"
          >
            <CodeBracketIcon className="size-4 self-center" />
          </button>
          <button
            onClick={insertLink}
            className={clsx(
              'flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600',
              isLink && 'bg-neutral-200 dark:bg-neutral-600'
            )}
            aria-label="Insert Link"
          >
            <LinkIcon className="size-4 self-center" />
          </button>
          {isLink &&
            createPortal(<FloatingLinkEditor editor={editor} />, document.body)}
          <Divider />
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'left')
            }}
            className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600"
            aria-label="Left Align"
          >
            <Bars3BottomLeftIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'center')
            }}
            className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600"
            aria-label="Center Align"
          >
            <Bars3BottomCenterIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'right')
            }}
            className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600"
            aria-label="Right Align"
          >
            <Bars3BottomRightIcon className="size-4 self-center" />
          </button>
          <button
            onClick={() => {
              editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, 'justify')
            }}
            className="flex rounded-md p-2.5 enabled:hover:bg-neutral-300 dark:enabled:hover:bg-neutral-600"
            aria-label="Justify Align"
          >
            <Bars3Icon className="size-4 self-center" />
          </button>{' '}
        </>
      )}

      <button
        onClick={() => {
          props.handleDelete()
        }}
        className="ml-auto cursor-pointer rounded-md p-2.5 align-middle hover:bg-red-300 dark:hover:bg-red-600"
        aria-label="Trash"
      >
        <TrashIcon className="size-4 self-center" />
      </button>
    </div>
  )
}
