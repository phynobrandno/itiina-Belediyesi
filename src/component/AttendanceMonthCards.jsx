import { Check, X } from "lucide-react";
import "./AttendanceMonthCards.css";

const WEEKDAYS = Array.from({ length: 7 }, (_, index) =>
  new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(
    new Date(2023, 0, index + 1)
  )
);

function formatSignatureStatus(status) {
  if (status === "signed") return "Signed";
  if (status === "authorized") return "Awaiting signature";
  return "Not authorized";
}

export default function AttendanceMonthCards({
  workers,
  monthKey,
  dayCount,
  attendanceByWorkerDate,
  signatureByWorkerMonth,
}) {
  const [year, month] = monthKey.split("-").map(Number);
  const firstDayOffset = new Date(year, month - 1, 1).getDay();

  return (
    <div className="attendance-month-cards">
      {workers.map((worker) => {
        const days = Array.from({ length: dayCount }, (_, index) => {
          const date = `${monthKey}-${String(index + 1).padStart(2, "0")}`;
          const status =
            attendanceByWorkerDate.get(`${worker.id}:${date}`) || "";
          return { date, day: index + 1, status };
        });
        const presentCount = days.filter(
          ({ status }) => status === "present"
        ).length;
        const absentCount = days.filter(
          ({ status }) => status === "absent"
        ).length;
        const signature = signatureByWorkerMonth.get(
          `${worker.id}:${monthKey}`
        );

        return (
          <article className="attendance-month-card" key={worker.id}>
            <header className="attendance-month-card-heading">
              <div>
                <strong className="notranslate" translate="no">
                  {worker.full_name}
                </strong>
                <small>
                  {worker.worker_code ? (
                    <span className="notranslate" translate="no">
                      {worker.worker_code}
                    </span>
                  ) : (
                    "Employee"
                  )}
                </small>
              </div>
              <div className="attendance-month-card-totals">
                <span className="is-present">{presentCount} present</span>
                <span className="is-absent">{absentCount} absent</span>
              </div>
            </header>

            <div
              className="attendance-month-card-calendar"
              role="group"
              aria-label={`${monthKey} daily attendance for ${worker.full_name}`}
            >
              {WEEKDAYS.map((weekday, index) => (
                <span className="attendance-month-card-weekday" key={`${weekday}-${index}`}>
                  {weekday}
                </span>
              ))}
              {Array.from({ length: firstDayOffset }, (_, index) => (
                <span
                  className="attendance-month-card-empty-day"
                  aria-hidden="true"
                  key={`empty-${index}`}
                />
              ))}
              {days.map(({ date, day, status }) => {
                const label =
                  status === "present"
                    ? "Present"
                    : status === "absent"
                      ? "Absent"
                      : "No record";

                return (
                  <span
                    className={`attendance-month-card-day ${
                      status === "present"
                        ? "is-present"
                        : status === "absent"
                          ? "is-absent"
                          : ""
                    }`}
                    key={date}
                    title={`${date}: ${label}`}
                    aria-label={`${date}: ${label}`}
                  >
                    <small>{day}</small>
                    {status === "present" ? (
                      <Check size={12} aria-hidden="true" />
                    ) : status === "absent" ? (
                      <X size={12} aria-hidden="true" />
                    ) : (
                      <span aria-hidden="true">—</span>
                    )}
                  </span>
                );
              })}
            </div>

            <footer className="attendance-month-card-signature">
              <span>Signature</span>
              <strong>
                {formatSignatureStatus(signature?.status)}
              </strong>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
