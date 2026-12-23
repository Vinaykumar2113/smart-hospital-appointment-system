# Hospital Appointment Simulator

[![CI](https://github.com/Vinaykumar2113/smart-hospital-appointment-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Vinaykumar2113/smart-hospital-appointment-system/actions/workflows/ci.yml)

A small web page that shows the booking rules of a hospital appointment system, and why simultaneous bookings need a lock.

- A doctor cannot have overlapping appointments
- A patient can have at most 2 appointments a day, and not two at once
- Cancelling frees the slot
- Two people can request the same slot at once, with and without a lock, to show how double booking happens

It is a simulator: plain JavaScript in the browser, with no server or database. The lock in `booking.js` stands in for a pessimistic database lock (`SELECT ... FOR UPDATE`, or `PESSIMISTIC_WRITE` in Spring Data JPA).

## Run it

Browsers block JavaScript modules opened straight from disk, so use a local server:

```bash
python -m http.server 8000
```

Open http://localhost:8000. Run the tests with `npm test` (Node 22+).
