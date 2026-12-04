# Disclosure policy

How long a finding stays private depends on whether the file's behaviour is deliberate.

## Deliberately malicious files

Published as soon as review confirms the finding, so people can remove the file.

1. A reviewer confirms the finding and a second reviewer checks it if the severity is critical.
2. The advisory is published with `intentional: true` and `timeline.notified: null`.
3. The registry or host is asked to remove the file at the same time.

The author is not warned first. Warning them would only give them time to change the file or move it.

## Accidental flaws

The maintainer gets **30 days** to fix the file before the advisory is published.

1. The maintainer is notified privately with the evidence. The date goes in `timeline.notified`.
2. If they ship a fix, the advisory is published with `status: "fixed"` and the fixed version's hash in `fixed_sha256`. It can go out as soon as the fix is available.
3. If the registry removes the file, the advisory is published with `status: "removed"`.
4. If nothing changes, the advisory is published with `status: "unfixed"` no earlier than 30 days after notification.

The validator enforces step 4: an unfixed accidental advisory dated less than 30 days after `timeline.notified` fails the build.

### Exceptions

- **Active exploitation.** If there is evidence the flaw is being used against people, publish early and record why in `database_specific.early_disclosure_reason`.
- **Unreachable maintainer.** If no contact works for 14 days, the 30 days run from the first attempt.
- **Extensions.** A maintainer working on a fix can ask for up to 14 more days once.

## Disputes and corrections

- A maintainer can dispute any advisory through the private report form.
- Every dispute gets a written answer within 14 days.
- Changes are made by editing the advisory and updating `modified`. Withdrawals set `withdrawn` and `database_specific.withdrawn_reason`. Advisories are never deleted, so every correction stays in the public history.
