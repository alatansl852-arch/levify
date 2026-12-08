import React, { useState } from 'react';
import { LeaveType } from '@/contexts/LeaveContext';
import { leaveTypeLabels, leaveTypeDescriptions } from '@/lib/leave-utils';
import { leaveGuide, monetizationGuide } from '@/lib/leave-guide';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BookOpen } from 'lucide-react';

const ORDER: LeaveType[] = [
  'vacation', 'forced', 'sick', 'special_privilege',
  'maternity', 'paternity', 'solo_parent', 'study', 'vawc', 'rehabilitation',
  'special_emergency', 'calamity', 'adoption',
  'terminal', 'other',
];

interface LeaveGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Leave types the current user can't file (shown greyed out with a note). */
  blockedTypes?: string[];
}

export function LeaveGuideDialog({ open, onOpenChange, blockedTypes = [] }: LeaveGuideDialogProps) {
  const [expanded, setExpanded] = useState<LeaveType | 'monetization' | null>(null);

  const toggle = (key: LeaveType | 'monetization') =>
    setExpanded((cur) => (cur === key ? null : key));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Leave guide
          </DialogTitle>
          <DialogDescription>
            Types of leave, number of days, and requirements under the CSC Omnibus Rules on Leave
            (CS Form No. 6, Revised 2020). Select a row to see the full requirements.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Type of leave</th>
                <th className="px-3 py-2 font-medium">Description</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">Number of days</th>
                <th className="px-3 py-2 font-medium">When to file</th>
              </tr>
            </thead>
            <tbody>
              {ORDER.map((type) => {
                const g = leaveGuide[type];
                if (!g) return null;
                const blocked = blockedTypes.includes(type);
                const isOpen = expanded === type;
                return (
                  <React.Fragment key={type}>
                    <tr
                      className={`border-t cursor-pointer hover:bg-muted/40 ${blocked ? 'opacity-50' : ''} ${isOpen ? 'bg-muted/40' : ''}`}
                      onClick={() => toggle(type)}
                    >
                      <td className="px-3 py-2 align-top">
                        <p className="font-medium">{leaveTypeLabels[type]}</p>
                        <p className="text-xs text-muted-foreground">{leaveTypeDescriptions[type]}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge variant="outline" className="text-[10px]">{g.category}</Badge>
                          {g.sex && (
                            <Badge variant="secondary" className="text-[10px]">
                              {g.sex === 'female' ? 'Female only' : 'Male only'}
                            </Badge>
                          )}
                          {blocked && <Badge variant="destructive" className="text-[10px]">Not available to you</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-2 align-top">{g.summary}</td>
                      <td className="px-3 py-2 align-top whitespace-nowrap">{g.days}</td>
                      <td className="px-3 py-2 align-top">{g.filing}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-muted/20">
                        <td colSpan={4} className="px-3 pb-3 pt-1">
                          <p className="text-xs font-semibold mb-1">Requirements</p>
                          <ul className="list-disc pl-5 space-y-0.5 text-xs">
                            {g.requirements.map((r) => <li key={r}>{r}</li>)}
                          </ul>
                          {g.requiredUploads && (
                            <p className="mt-2 text-xs">
                              <span className="font-semibold">Must be attached when filing: </span>
                              {g.requiredUploads.join(', ')}
                            </p>
                          )}
                          {g.checkedBy && (
                            <p className="mt-1 text-xs text-muted-foreground">{g.checkedBy}.</p>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              <tr
                className={`border-t cursor-pointer hover:bg-muted/40 ${expanded === 'monetization' ? 'bg-muted/40' : ''}`}
                onClick={() => toggle('monetization')}
              >
                <td className="px-3 py-2 align-top">
                  <p className="font-medium">Monetization of Leave Credits</p>
                  <p className="text-xs text-muted-foreground">CSC MC No. 41, s. 1998, as amended</p>
                </td>
                <td className="px-3 py-2 align-top">{monetizationGuide.summary}</td>
                <td className="px-3 py-2 align-top">{monetizationGuide.days}</td>
                <td className="px-3 py-2 align-top">{monetizationGuide.filing}</td>
              </tr>
              {expanded === 'monetization' && (
                <tr className="bg-muted/20">
                  <td colSpan={4} className="px-3 pb-3 pt-1">
                    <p className="text-xs font-semibold mb-1">Requirements</p>
                    <ul className="list-disc pl-5 space-y-0.5 text-xs">
                      {monetizationGuide.requirements.map((r) => <li key={r}>{r}</li>)}
                    </ul>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-muted-foreground">
          Staff leave is reviewed by HR, then OVCAF. Faculty leave is reviewed by HR, OVCAA, then OVCAF.
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** Small button that opens the guide — drop it anywhere. */
export function LeaveGuideButton({ blockedTypes }: { blockedTypes?: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <BookOpen className="mr-2 h-4 w-4" />
        Leave guide
      </Button>
      <LeaveGuideDialog open={open} onOpenChange={setOpen} blockedTypes={blockedTypes} />
    </>
  );
}