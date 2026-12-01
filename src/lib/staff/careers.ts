/** Job application stages, shown in the staff area's Careers pages */
export const APPLICATION_STATUS = [
  { key: "new", label: "New", tone: "amber" },
  { key: "shortlisted", label: "Shortlisted", tone: "teal" },
  { key: "interview", label: "Interview", tone: "teal" },
  { key: "offered", label: "Offered", tone: "green" },
  { key: "hired", label: "Hired", tone: "green" },
  { key: "rejected", label: "Not taken forward", tone: "slate" },
] as const;

export const applicationStatus = (key: string) => APPLICATION_STATUS.find((s) => s.key === key) ?? APPLICATION_STATUS[0];
