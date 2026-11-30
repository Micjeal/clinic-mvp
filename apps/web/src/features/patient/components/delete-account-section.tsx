"use client";

import {useState,useTransition} from "react";
import {Trash2} from "lucide-react";

import {deletePatientAccountAction} from "@/server/actions/patient-profile.actions";

export function DeleteAccountSection(){
  const [confirming,setConfirming]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [pending,startTransition]=useTransition();

  return (
    <section aria-labelledby="delete-account-title" className="patient-profile-card patient-delete-account">
      <div className="patient-profile-card__heading">
        <div>
          <p className="eyebrow">Danger zone</p>
          <h2 id="delete-account-title">Delete account</h2>
        </div>
      </div>
      <p className="patient-delete-account__text">
        Permanently deletes your portal login and removes your personal details.
        Your medical records are kept by the clinic for care and legal purposes,
        but they will no longer be linked to you. Upcoming appointments will be cancelled.
        This cannot be undone.
      </p>
      {error?<p className="error" role="alert">{error}</p>:null}
      {confirming?(
        <div className="patient-delete-account__confirm">
          <p>Are you sure you want to delete your account?</p>
          <div className="patient-delete-account__actions">
            <button className="btn btn--danger" disabled={pending} onClick={()=>startTransition(async()=>{setError(null);const result=await deletePatientAccountAction();if(result&&"error"in result&&result.error)setError(result.error);})} type="button">
              {pending?"Deleting…":"Yes, delete my account"}
            </button>
            <button className="btn btn--secondary" disabled={pending} onClick={()=>setConfirming(false)} type="button">Keep my account</button>
          </div>
        </div>
      ):(
        <button className="btn btn--danger" onClick={()=>{setError(null);setConfirming(true);}} type="button">
          <Trash2 aria-hidden="true"/>Delete my account
        </button>
      )}
    </section>
  );
}
