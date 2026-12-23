/**
 * Booking rules for the simulator. No page code here, so the rules can be tested alone.
 *
 * Times are minutes after midnight. A booking takes three steps, as it would in a
 * database transaction: lock the doctor's rows, check the rules, then save.
 */
export const DAILY_LIMIT = 2
export const OPENS = 9 * 60
export const CLOSES = 17 * 60

export class BookingError extends Error {}

export const formatTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Slots may touch: one can start at the minute another ends. */
export const overlaps = (a, b) => a.start < b.end && b.start < a.end

export class Clinic {
  constructor() {
    this.appointments = []
    this.nextId = 1
    this.locks = new Map()
  }

  active(filter) {
    return this.appointments.filter(
      (a) => a.status === 'booked' && Object.entries(filter).every(([key, value]) => a[key] === value),
    )
  }

  /** Throw a BookingError if the request breaks a rule. */
  check({ doctor, patient, date, start, end }) {
    if (!(start >= OPENS && end <= CLOSES && start < end)) {
      throw new BookingError(`Appointments run from ${formatTime(OPENS)} to ${formatTime(CLOSES)}.`)
    }
    const clash = this.active({ doctor, date }).find((a) => overlaps(a, { start, end }))
    if (clash) {
      throw new BookingError(`${doctor} is busy from ${formatTime(clash.start)} to ${formatTime(clash.end)}.`)
    }
    const own = this.active({ patient, date })
    if (own.length >= DAILY_LIMIT) {
      throw new BookingError(`${patient} already has ${DAILY_LIMIT} appointments that day.`)
    }
    if (own.some((a) => overlaps(a, { start, end }))) {
      throw new BookingError(`${patient} has another appointment at that time.`)
    }
  }

  save(request) {
    const appointment = { ...request, id: this.nextId++, status: 'booked' }
    this.appointments.push(appointment)
    return appointment
  }

  /** Wait for each key's lock in turn. Sorting the keys means two bookings can never deadlock. */
  async lock(keys) {
    const releases = []
    for (const key of [...keys].sort()) {
      const previous = this.locks.get(key) ?? Promise.resolve()
      let release
      this.locks.set(key, new Promise((resolve) => { release = resolve }))
      await previous
      releases.push(release)
    }
    return () => releases.forEach((release) => release())
  }

  /**
   * Book an appointment. `pause` stands for the time between the check and the save,
   * which is when another request can slip in if nothing is locked.
   */
  async book(request, { useLock = true, pause = async () => {}, log = () => {} } = {}) {
    const keys = [`doctor:${request.doctor}:${request.date}`, `patient:${request.patient}:${request.date}`]
    const release = useLock ? await this.lock(keys) : () => {}
    try {
      log(useLock ? 'got the lock' : 'started without a lock')
      this.check(request)
      log('checked the slot: free')
      await pause()
      const appointment = this.save(request)
      log('saved the booking')
      return appointment
    } catch (error) {
      if (error instanceof BookingError) log(`refused: ${error.message}`)
      throw error
    } finally {
      release()
    }
  }

  cancel(id) {
    const appointment = this.appointments.find((a) => a.id === id && a.status === 'booked')
    if (!appointment) throw new BookingError('That appointment is not booked.')
    appointment.status = 'cancelled'
    return appointment
  }
}
