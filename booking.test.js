import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BookingError, Clinic } from './booking.js'

const slot = (change = {}) => ({
  doctor: 'Dr. Rao', patient: 'Asha', date: '2027-01-04', start: 600, end: 630, ...change,
})
const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

test('a doctor cannot have overlapping appointments', async () => {
  const clinic = new Clinic()
  await clinic.book(slot())
  for (const [start, end] of [[600, 630], [615, 645], [590, 605], [590, 640], [610, 620]]) {
    await assert.rejects(clinic.book(slot({ patient: 'Ravi', start, end })), BookingError)
  }
})

test('back to back slots, other doctors and other days are fine', async () => {
  const clinic = new Clinic()
  await clinic.book(slot())
  await clinic.book(slot({ patient: 'Ravi', start: 630, end: 660 }))
  await clinic.book(slot({ patient: 'Ravi', doctor: 'Dr. Iyer' }))
  await clinic.book(slot({ patient: 'Ravi', date: '2027-01-05' }))
})

test('a patient can have two appointments a day', async () => {
  const clinic = new Clinic()
  await clinic.book(slot())
  await clinic.book(slot({ start: 660, end: 690 }))
  await assert.rejects(clinic.book(slot({ start: 720, end: 750 })), /already has 2/)
  await clinic.book(slot({ start: 720, end: 750, date: '2027-01-05' }))
})

test('a patient cannot be in two places at once', async () => {
  const clinic = new Clinic()
  await clinic.book(slot())
  await assert.rejects(clinic.book(slot({ doctor: 'Dr. Iyer' })), /another appointment/)
})

test('cancelling frees the slot and the daily limit', async () => {
  const clinic = new Clinic()
  const first = await clinic.book(slot())
  await clinic.book(slot({ start: 660, end: 690 }))
  clinic.cancel(first.id)
  await clinic.book(slot())
  assert.throws(() => clinic.cancel(first.id), BookingError)
})

test('bookings outside opening hours are refused', async () => {
  for (const [start, end] of [[530, 560], [1010, 1030], [630, 600], [NaN, 600]]) {
    await assert.rejects(new Clinic().book(slot({ start, end })), BookingError)
  }
})

test('with the lock, only one of two simultaneous requests wins', async () => {
  const clinic = new Clinic()
  const results = await Promise.allSettled(
    ['Asha', 'Ravi'].map((patient) => clinic.book(slot({ patient }), { pause })),
  )
  assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'rejected'])
})

test('without the lock, both win and the doctor is double booked', async () => {
  const clinic = new Clinic()
  await Promise.all(['Asha', 'Ravi'].map((patient) => clinic.book(slot({ patient }), { useLock: false, pause })))
  assert.equal(clinic.active({ doctor: 'Dr. Rao' }).length, 2)
})

test('the lock also protects the daily limit across doctors', async () => {
  const clinic = new Clinic()
  const requests = ['A', 'B', 'C'].map((doctor, i) => slot({ doctor, start: 600 + i * 60, end: 630 + i * 60 }))
  const results = await Promise.allSettled(requests.map((r) => clinic.book(r, { pause })))
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2)
})
