"use server";

import { z } from "zod";
import { safeServerMessage } from "@/server/errors";
import { logServerError } from "@/server/logging";
import { getPatientBrief } from "@/server/services/patient-records.service";

export async function getPatientBriefAction(patientId: string) {
  try {
    return await getPatientBrief(z.string().uuid().parse(patientId));
  } catch (error) {
    logServerError("patients", "patient-brief-load-failed", error);
    return { error: safeServerMessage(error, "We couldn't load this patient.") };
  }
}
