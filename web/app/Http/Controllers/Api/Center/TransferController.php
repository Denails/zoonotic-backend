<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\Center;
use App\Models\Patient;
use App\Models\PatientTransfer;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Center-to-center patient transfers. Staff of the patient's center ask;
 * the Co-Admin of the receiving center accepts or declines. On accept, the
 * patient record and the remaining doses move to the new center.
 */
class TransferController extends Controller
{
    public function index(Request $request)
    {
        $center = $this->centerScope($request->user());

        return PatientTransfer::with(['patient:id,patient_code,first_name,last_name', 'fromCenter:id,name', 'toCenter:id,name'])
            ->when($center, fn ($q) => $q->where(fn ($w) => $w->where('from_center_id', $center)->orWhere('to_center_id', $center)))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->latest('id')->paginate(50);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['required', 'integer', 'exists:patients,id'],
            'to_center_id' => ['required', 'integer', 'exists:centers,id'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);
        $patient = Patient::findOrFail($data['patient_id']);
        $this->authorizeCenter($request->user(), $patient->registered_center_id);
        $to = Center::findOrFail($data['to_center_id']);
        if ($to->id === $patient->registered_center_id || $to->accreditation_status !== 'accredited' || ! $to->is_active) {
            throw ValidationException::withMessages(['to_center_id' => 'Choose another accredited center.']);
        }
        if (PatientTransfer::where('patient_id', $patient->id)->where('status', 'pending')->exists()) {
            throw ValidationException::withMessages(['patient_id' => 'This patient already has a pending transfer.']);
        }
        $transfer = PatientTransfer::create([
            'patient_id' => $patient->id, 'from_center_id' => $patient->registered_center_id, 'to_center_id' => $to->id,
            'reason' => $data['reason'] ?? null, 'status' => 'pending', 'requested_by' => $request->user()->id,
        ]);

        return response()->json($transfer, 201);
    }

    public function accept(Request $request, PatientTransfer $transfer)
    {
        $this->assertReceiver($request, $transfer);
        DB::transaction(function () use ($transfer, $request) {
            $transfer->update(['status' => 'accepted', 'decided_by' => $request->user()->id, 'decided_at' => now()]);
            $transfer->patient->update(['registered_center_id' => $transfer->to_center_id]);
            DB::table('vaccination_schedules')->where('patient_id', $transfer->patient_id)->where('status', 'scheduled')
                ->update(['center_id' => $transfer->to_center_id, 'updated_at' => now()]);
        });

        return $transfer->refresh();
    }

    public function decline(Request $request, PatientTransfer $transfer)
    {
        $this->assertReceiver($request, $transfer);
        $data = $request->validate(['decline_reason' => ['required', 'string', 'max:500']]);
        $transfer->update($data + ['status' => 'declined', 'decided_by' => $request->user()->id, 'decided_at' => now()]);

        return $transfer;
    }

    public function cancel(Request $request, PatientTransfer $transfer)
    {
        $this->authorizeCenter($request->user(), $transfer->from_center_id);
        abort_unless($transfer->status === 'pending', 422, 'Only a pending transfer can be cancelled.');
        $transfer->update(['status' => 'cancelled']);

        return $transfer;
    }

    private function assertReceiver(Request $request, PatientTransfer $transfer): void
    {
        abort_unless($request->user()->hasRole(Role::CO_ADMIN), 403, 'Only the Co-Admin of the receiving center can decide.');
        $this->authorizeCenter($request->user(), $transfer->to_center_id);
        abort_unless($transfer->status === 'pending', 422, 'This transfer was already decided.');
    }
}
