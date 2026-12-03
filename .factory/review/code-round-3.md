CHANGES REQUESTED (condensed copy)
Findings 4-7 fixed.
8 Major: POST /tracking/location row said "any failure is dropped"; network/401/429/5xx keep the position and resend.
9 Major: POST /auth/login row attributed reasonFor to 400/403/429; real: 400 invalid credentials, 429 rate limit, rest server text.
10 Major: POD upload-url row: 403/404 are rejected, not queued.
11 Minor: incident rows omit 403/404 on upload-url.
PENDING FOR HUMAN: 8, 9, 10 (doc text only, no code). After round 3 they were corrected by hand without a 4th review round.
Round 3, bfad846..5fb8351, 0 Blocker, 3 Major, 1 Minor.
