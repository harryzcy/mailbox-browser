import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import EmailMenuBar from 'components/emails/EmailMenuBar'
import EmailTableView from 'components/emails/EmailTableView'

import { useInboxContext } from 'contexts/InboxContext'

import { useOutsideClick } from 'hooks/useOutsideClick'

import {
  deleteEmail,
  markEmailAsRead,
  markEmailAsUnread,
  trashEmail
} from 'services/emails'

export default function EmailList() {
  const {
    hasMore,
    loadFailed,
    emails,
    removeFromList,
    markReadInList,
    markUnreadInList,
    year,
    month,
    setLoadMoreEmails,
    hasPreviousPage,
    goNextPage,
    goPreviousPage
  } = useInboxContext()

  const [selected, setSelected] = useState<string[]>([])

  const menuRef = useRef<HTMLDivElement>(null)
  const emailViewRef = useRef<HTMLDivElement>(null)
  useOutsideClick([menuRef, emailViewRef], () => {
    setSelected([])
  })
  const { scrollYPosition, setScrollYPosition } = useInboxContext()
  useEffect(() => {
    emailViewRef.current?.scrollTo(0, scrollYPosition)
    // Restores the saved position once on mount. scrollYPosition is written by
    // this list's own onScroll handler, so depending on it would make every
    // scroll event scroll the list again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [])

  const toggleSelected = (messageID: string) => {
    if (selected.includes(messageID)) {
      setSelected(selected.filter((s) => s !== messageID))
    } else {
      setSelected([...selected, messageID])
    }
  }

  const handleDelete = async () => {
    const emailsToBeDeleted = emails.filter((e) =>
      selected.includes(e.messageID)
    )
    const deletedIDs: string[] = []
    for (const email of emailsToBeDeleted) {
      try {
        if (email.type === 'draft') {
          await deleteEmail(email.messageID)
        } else {
          await trashEmail(email.messageID)
        }
        deletedIDs.push(email.messageID)
      } catch (e) {
        console.error('Failed to delete email', e)
      }
    }
    if (deletedIDs.length < emailsToBeDeleted.length) {
      toast.error('Failed to delete some emails')
    }
    removeFromList(deletedIDs)
    setSelected(selected.filter((id) => !deletedIDs.includes(id)))
  }

  const handleRead = async () => {
    const selectedEmails = emails.filter((e) => selected.includes(e.messageID))
    for (const email of selectedEmails) {
      if (!email.unread) continue
      try {
        await markEmailAsRead(email.messageID)
      } catch (e) {
        console.error('Failed to mark email as read', e)
        toast.error('Failed to mark email as read')
      }
    }
    markReadInList(selected)
    setSelected([])
  }

  const handleUnread = async () => {
    const selectedEmails = emails.filter((e) => selected.includes(e.messageID))
    for (const email of selectedEmails) {
      if (email.unread) continue
      try {
        await markEmailAsUnread(email.messageID)
      } catch (e) {
        console.error('Failed to mark email as unread', e)
        toast.error('Failed to mark email as unread')
      }
    }
    markUnreadInList(selected)
    setSelected([])
  }

  return (
    <>
      <div ref={menuRef} className="preflight mb-4 px-2 md:px-0">
        <EmailMenuBar
          emailIDs={selected}
          handleBack={() => {
            setSelected([])
          }}
          showOperations={selected.length > 0}
          // eslint-disable-next-line @typescript-eslint/no-misused-promises
          handleDelete={handleDelete}
          // eslint-disable-next-line @typescript-eslint/no-misused-promises
          handleRead={handleRead}
          // eslint-disable-next-line @typescript-eslint/no-misused-promises
          handleUnread={handleUnread}
          hasPrevious={hasPreviousPage}
          hasNext={true}
          goPrevious={goPreviousPage}
          goNext={goNextPage}
        >
          <span className="w-16">
            {year}-{month.toString().padStart(2, '0')}
          </span>
        </EmailMenuBar>
      </div>
      <div
        ref={emailViewRef}
        className="preflight mb-4 overflow-scroll rounded-md px-2 md:px-0"
        onScroll={() => {
          if (!emailViewRef.current) return
          setScrollYPosition(emailViewRef.current.scrollTop)
        }}
      >
        <EmailTableView
          emails={emails}
          selected={selected}
          toggleSelected={toggleSelected}
          hasMore={hasMore}
          loadFailed={loadFailed}
          setLoadMoreEmails={setLoadMoreEmails}
        />
      </div>
    </>
  )
}
