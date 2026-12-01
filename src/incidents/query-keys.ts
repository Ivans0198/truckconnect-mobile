export const INCIDENTS_KEY = ["incidents"] as const;
export const INCIDENTS_LIST_KEY = ["incidents", "list"] as const;
export const incidentKey = (id: string) => ["incidents", id] as const;
