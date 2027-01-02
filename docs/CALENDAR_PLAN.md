# Calendar and viewing booking plan (Phase 10)

One calendar for the team, a link where clients ask for a viewing time, WhatsApp reminders before viewings, and a copy of each agent's appointments in Google or Outlook.

**Status:** planned 2026-12-31. The owner answered the four business questions below the same day. They approved building part 10A the same day. **10A is on staging since 2026-12-31** (`c84aedd`). **10B is built (2026-12-31), not on staging yet.** 10B to 10D are not approved for building.

## Decisions by the owner (2026-12-31)

| Question | Answer |
| --- | --- |
| What an agent sees of a colleague's calendar | Busy times only, never the client, property or address |
| When a client picks a time from a link | The agent confirms first |
| WhatsApp reminders to clients | Automatic once the company owner switches them on, only to clients who agreed. Every other message still needs a person's approval |
| Google and Outlook | EstateOS appointments are copied out. Private events there only block time, without their titles. Changes are made in EstateOS |

## What exists today

- **Appointments:** viewings (`LeadPropertyViewing`), meetings (`CommunicationMeeting`) and planned video calls (`VideoCall`). Follow-ups and work tasks have a due time.
- **No calendar page:** each list lives in its own module.
- **Viewings have gaps:** no length, no way to move one (it must be cancelled and booked again), and no warning about two bookings at once.
- **Availability:** an agent can be marked unavailable for lead distribution. There are no personal working hours.
- **WhatsApp:** approved Meta templates can be sent, but only as replies a person approved.
- **Mailboxes:** Gmail and Microsoft sign-in exist for the inbox, without any calendar permission.

## Four parts, each released separately

| Part | What it adds | Needs from the owner |
| --- | --- | --- |
| 10A Calendar | Calendar page, moving viewings, working hours, warnings, reminders for agents | Nothing |
| 10B Booking link | A client asks for a time, the agent confirms | Nothing |
| 10C Client reminders | Automatic WhatsApp reminders | A message template approved by Meta, and switching it on |
| 10D Google and Outlook | Copy out, read busy times | Calendar permission in the Google and Microsoft app settings, and later their verification |

10B comes before 10C because the booking page is where clients can agree to reminders. 10D comes last because it depends on Google's and Microsoft's reviews, and the other parts work without it.

## 10A: calendar

- **Page:** `/calendar`, in the menu next to Tasks. Day, week and month on a computer; a day list on a phone. Dubai time, 12-hour clock.
- **Shows:** viewings, meetings, planned video calls and personal busy time as blocks. Follow-ups and tasks are listed at the top of their day and do not block time.
- **Team view:** choose colleagues to see side by side.
- **Booking from the calendar:** choose a free time, then the lead and property. The existing rules stay: the property must be on the lead's shortlist and available, and an agent must be assigned to both.
- **Length:** a viewing takes 60 minutes unless changed (15 minutes to 4 hours). Viewings booked before this release count as 60 minutes.
- **Moving a viewing:** drag it, or change the time on the form. The history keeps the old and new time, and the client's confirmation goes back to "Awaiting confirmation", because they agreed to another time.
- **Two bookings at once:** a warning, not a block. It appears when the agent is busy or when the property already has a viewing then. The person can choose **Book anyway**. The warning never names a client the person may not see.
- **Working hours:** each person sets their own week. The starting value is Monday to Saturday, 9 AM to 6 PM.
- **Busy time:** a person can block time for themselves. Only they see its title; everyone else, owners included, sees "Busy".
- **Agent reminder:** a notification one hour before each viewing, in EstateOS and on the phone app where notifications are turned on.

### How 10A works

- **Code:** [src/modules/calendar](../src/modules/calendar). `model.ts` holds the rules for days, lengths, working hours and input; `redact.ts` decides what a person may see, before anything is sent to the browser.
- **Address:** `/calendar?view=week&date=2027-01-04&people=<ids>`, up to six people. The page always shows Dubai days, whatever clock the computer uses.
- **Clash check:** done in the database, in the transaction that saves the viewing. It counts the agent's viewings, meetings, planned video calls and busy time, and the property's other viewings. The refusal has the code `VIEWING_CLASH` and says only "the agent is busy" or "the property already has a viewing". **Book anyway** sends the same request without the check.
- **The phone app** books as before: without a length (an hour) and without the warning.
- **Dragging** opens the form with the new time filled in. Nothing moves until it is saved.
- **Moving is not a new viewing:** it does not start "Viewing scheduled" workflows again.
- **After a lead or property changes hands,** the old agent still sees their appointment as "Viewing", without the details they can no longer open. An administrator can assign it to someone else.
- **Private from owners too:** the title of someone's busy time, and team video calls they are not in.
- **Reminders:** sent by the every-minute worker and marked in the same transaction as the notification, so each is sent once. A new time brings a new reminder. A viewing booked less than an hour ahead is announced within about a minute.
- **Limits:** up to 1,000 appointments of each kind on one page; the page says when some are missing. Holidays and public days off are not known to EstateOS.

### Changes after the owner's test (2026-12-31)

- **Assigned agent:** if the lead's agent can't take the chosen property, they stay in the list, disabled, as "(no access to this property)", and nobody is chosen for the person. The rule itself is unchanged: an agent needs both the lead and the property ([assignees.ts](../src/modules/calendar/assignees.ts)).
- **Working hours:** booking, **Change time** and dragging warn when the viewing doesn't fit the assigned agent's hours, in the same message as a clash. The server checks in Dubai time ([time-check.ts](../src/modules/calendar/server/time-check.ts)). A viewing may start exactly as the day opens and end exactly as it closes. An agent who saved no hours has the default week. The phone app asks for no warnings, as before.
- **Notes:** the calendar's details show a viewing's notes, only to someone who sees both the client and the property.
- **Links to a lead's section** (`#lead-shortlist`, `#lead-viewings`) scroll once the section has loaded.

## 10B: booking link

1. On a lead's shortlisted property, the agent selects **Send booking link**. EstateOS makes the link; the agent copies it or puts it in a reply, which is approved and sent like any other.
2. The client sees the property's title and area, the company, the agent's name and the agent's free times for the next 14 days. The page never shows the unit number, the exact address or why a time is taken.
3. The client picks a time and can add a note. A separate box, never ticked for them, lets them agree to WhatsApp reminders about their viewings.
4. The agent gets a notification and chooses **Confirm**, **Offer another time** or **Decline**. Confirming books the viewing in one step, after checking the time again.
5. The same link shows the client the answer, and lets them cancel or ask for another time.

- **Waiting requests:** a requested time is not offered to anyone else for 24 hours. After that, the agent and the administrators are reminded.
- **Notice:** the earliest time offered is 4 hours ahead.
- **Telling the client:** EstateOS prepares a confirmation message for the agent to approve. Only reminders are automatic.
- **Link safety:** made from a server key and a version number, never stored, valid for 14 days or until replaced. A wrong, expired or replaced link all look the same. Requests are rate limited, and search engines are told not to list the page.

### How 10B works

- **Records:** `ViewingRequest` holds one row for each lead and property: the agent, length, link version and expiry, the state (`OPEN`, `REQUESTED`, `OFFERED`, `DECLINED`, `CONFIRMED`, `CANCELLED`), the asked or offered time and the viewing booked through it. What the client sees follows that viewing, so a time the agent moves or cancels by hand shows correctly.
- **The link:** `/viewing/` followed by the row's ID and a signature over the ID and version ([booking-link.ts](../src/modules/calendar/booking-link.ts)). The signing key is derived from `INBOX_TOKEN_ENCRYPTION_KEY`, so there is no new secret. Changing that key ends every link. **Make a new link** raises the version. Once a viewing is booked, the link works until the viewing is over, so the client can still cancel.
- **Free times** ([booking.ts](../src/modules/calendar/booking.ts)): half-hour starts inside the agent's working hours, leaving out their viewings, meetings, video calls and blocked time, other viewings of the property, and times held for other clients. The server works them out again when a client asks, and never says why a time is missing.
- **Accepting an offer** books at once, because the agent agreed to the time by offering it. If something was booked there meanwhile, the client is asked to choose again.
- **Changing a booked viewing:** the old time stays until the new one is confirmed, and then the same viewing moves.
- **Two people at once:** confirming locks the agent and the property, and checks the clash again in the same transaction. The agent can still **Book anyway**; a client can't.
- **What the client reads** about the property is built from its type, bedrooms, community and emirate. The reference, project and address are never used, because a reference can hold the unit number.
- **Reminder agreement:** `ViewingReminderAgreement` keeps the words, number, source and time, apart from marketing consent. The box shows only if the lead has a contact with a phone number. **Nothing is sent yet**: reminders are part 10C.
- **Unanswered requests:** the agent and administrators are reminded once, after 24 hours or 2 hours before the asked time, whichever is sooner (the every-minute tick).
- **History:** a client's steps are recorded on the lead as "The client, through the booking link".
- **Messages:** the invitation and confirmation are prepared text. The agent copies them, opens WhatsApp with them, or saves them as a draft reply in the lead's newest conversation, where the usual approval applies.
- **Handover:** if the lead or property goes to a colleague, the old link stops offering times. The new agent makes a new link and takes over a waiting request.

## 10C: WhatsApp reminders to clients

This is the first message EstateOS sends to a client without a person approving that message, so it has its own narrow path. It cannot send anything else.

**When it sends:** one reminder 24 hours before the viewing. The owner can add a second one 2 hours before.

**All of these must be true at the moment of sending:**

- the company **owner** has switched reminders on and chosen the template. An administrator can only switch them off;
- the client agreed to viewing reminders on WhatsApp. This is recorded on the contact with the wording, source and time, and is separate from marketing consent;
- the client has not said "STOP" and is not on the do-not-contact list;
- the viewing is still booked for that same time, and the lead is not archived;
- the WhatsApp channel is verified and switched to real customers (otherwise only test numbers receive it);
- the template is still approved by Meta, in the utility category, and unchanged since the owner chose it;
- it is between 9 AM and 9 PM in Dubai, and the channel's daily template limit is not reached.

**Rules:**

- **Once only:** one reminder for each viewing time. A moved viewing gets a new one. A failed send is not retried; the agent is told instead.
- **Seen by the team:** every reminder is in the inbox conversation, marked as automatic. A skipped one shows the reason on the viewing.
- **What it says:** the client's name, property title, date, time and agent's name. No unit number.
- **The client's answer:** if the template has the two buttons "Confirm" and "Another time", **Confirm** marks the viewing as confirmed and **Another time** notifies the agent. Any other answer is a normal inbox message.
- **Cost:** Meta may charge for each reminder. Since 1 October 2026 this includes utility messages inside the 24-hour window ([Meta's notice](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages)).
- **Channel:** Meta WhatsApp only at first. Gupshup is on hold and has never been tested live.

Meta requires [agreement before sending templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages), and a utility template must be about the person's own request, [with nothing promotional](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization). Meta decides the category when it reviews the template.

## 10D: Google and Outlook

- **Per person:** each member connects their own calendar in the calendar's settings. It is separate from the inbox mailbox, and disconnecting one does not affect the other.
- **Copy out:** viewings, meetings and planned video calls. Changes follow within a few minutes.
- **What is copied:** the kind of appointment, the property's title and area, the time and a link to EstateOS. The client's name, phone and email stay out, because the copy leaves EstateOS's access rules.
- **Changes made there:** not brought back. The copy says "Change this in EstateOS", and the next update restores it.
- **Busy times:** read every 15 minutes, and again just before a booking is confirmed. Only start and end are stored.
- **When someone leaves:** removing a member stops the sync and deletes the stored access.

| Provider | Permission to ask for | Good to know |
| --- | --- | --- |
| Google | Manage only a calendar EstateOS creates (`calendar.app.created`), and read free or busy (`calendar.freebusy`) | EstateOS cannot read the person's private events at all |
| Microsoft | `Calendars.ReadWrite` for the signed-in person | There is no narrower choice for adding events. EstateOS asks only for start, end and free or busy |

- **Free or busy in Outlook:** Microsoft's schedule lookup [does not support personal accounts](https://learn.microsoft.com/en-us/graph/api/calendar-getschedule?view=graph-rest-1.0), so EstateOS reads times from the person's own calendar view instead.
- **Before real customers:** while the Google app is in Testing, [access ends after 7 days](https://developers.google.com/identity/protocols/oauth2) and only listed test users can connect. Going live needs Google's verification, and Microsoft publisher verification. The exact Google permission names and their review level must be checked in the Google console before building.

## Who can do what

| | Owner, administrator | Manager | Agent |
| --- | --- | --- | --- |
| Own calendar, working hours, busy time | Yes | Yes | Yes |
| Colleagues' appointments | Full details | Busy times only | Busy times only |
| Titles of a colleague's personal busy time | No | No | No |
| Book and move viewings | All | No (no property access today) | On their own leads and properties |
| Send a booking link, answer a request | All | No | Their own |
| Client reminders | Owner on and off, administrator off only | No | See them on their own viewings |

A manager gets busy times only, because EstateOS has no verified teams or branches that would say whose details a manager may see. Busy times are worked out on the server; the details are never sent to the browser.

## Database

- **New connector `calendar`**, server-only like `deals`. The main one is about 700 KB of the 800 KB that hosting allows.
- **New columns:** `LeadPropertyViewing.durationMinutes`, optional so older rows and the phone app keep working.
- **New tables:** working hours, personal busy time, viewing requests, reminder settings, reminders sent or skipped, reminder agreement, calendar connections, busy times from outside, and copies sent out.
- Viewing changes keep their existing transaction, history, audit and workflow events. The times checked for a clash are read in the same transaction that books.

## Tests

- **Access:** another company sees nothing; an agent's browser receives no client, property or title for a colleague's appointment; a manager cannot book.
- **Booking:** moved viewings, clashes, two confirmations of the same time at once, working hours and time zones.
- **Link:** wrong, expired and replaced links, rate limits, and nothing private on the page.
- **Reminders:** every condition above, one at a time; sent once when two workers run together; nothing else can use this path.
- **Sync:** stand-in Google and Microsoft servers, withdrawn access, and that no client details leave EstateOS.

## Not in this phase

- Two-way sync, and booking from the agency's public website.
- Reminders by email or SMS, and reminders for meetings and video calls.
- Generating or signing Dubai's [Property Viewing Agreement](https://dubailand.gov.ae:443/media/4e4bkhxo/property_viewing_agreement.pdf).
- Routes between viewings, group viewings and open houses.
- A calendar screen in the phone app. Viewings booked there appear on this calendar.

## Still to confirm

- **A working broker:** 60 minutes, Monday to Saturday 9 AM to 6 PM, and 4 hours' notice as starting values. Also when the Property Viewing Agreement must be signed, which our search did not settle.
- **The compliance adviser:** the reminder agreement's wording, together with the open questions about client documents.
