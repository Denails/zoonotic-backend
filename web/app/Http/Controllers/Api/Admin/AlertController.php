<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Early warnings (alerts from predictions with P(High) >= theta). The CHO / CESU reviews and sends them. */
class AlertController extends Controller
{
    public function index(Request $request)
    {
        return Alert::with(['prediction:id,prediction_run_id,barangay_id,target_month,prob_high,risk_level', 'prediction.barangay:id,name'])
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->latest('id')->paginate(50)->through(fn ($a) => $a->toArray() + ['disclaimer' => self::DISCLAIMER]);
    }

    /**
     * Send to the given staff accounts, or else to everyone designated for the
     * disease and barangay (alert_designations).
     */
    public function send(Request $request, Alert $alert)
    {
        $data = $request->validate([
            'user_ids' => ['sometimes', 'array'], 'user_ids.*' => ['integer', 'exists:users,id'],
            'channel' => ['sometimes', Rule::in(['in_app', 'email', 'sms'])],
        ]);
        $alert->load('prediction.predictionRun.mlModel');
        $recipients = collect($data['user_ids'] ?? [])->map(fn ($id) => ['user_id' => $id, 'channel' => $data['channel'] ?? 'in_app']);
        if ($recipients->isEmpty()) {
            $recipients = DB::table('alert_designations')
                ->where(fn ($q) => $q->whereNull('disease_id')->orWhere('disease_id', $alert->prediction->predictionRun->mlModel->disease_id))
                ->where(fn ($q) => $q->whereNull('barangay_id')->orWhere('barangay_id', $alert->prediction->barangay_id))
                ->get(['user_id', 'channel'])->map(fn ($r) => (array) $r);
        }
        DB::transaction(function () use ($alert, $recipients, $request) {
            foreach ($recipients as $r) {
                DB::table('alert_recipients')->insertOrIgnore($r + ['alert_id' => $alert->id, 'delivery_status' => 'sent', 'sent_at' => now()]);
            }
            $alert->update(['status' => 'sent', 'sent_by' => $request->user()->id, 'sent_at' => now()]);
        });

        return ['alert' => $alert->refresh(), 'recipients' => $recipients->count()];
    }

    public function review(Request $request, Alert $alert)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['acknowledged', 'actioned', 'dismissed'])],
            'action_notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $alert->update($data + ['reviewed_by' => $request->user()->id, 'reviewed_at' => now()]);

        return $alert;
    }

    /** Who gets alerts for a disease / barangay (empty disease or barangay = all). */
    public function designations()
    {
        return DB::table('alert_designations as d')->join('users as u', 'u.id', '=', 'd.user_id')
            ->get(['d.id', 'd.user_id', 'u.first_name', 'u.last_name', 'd.disease_id', 'd.barangay_id', 'd.channel']);
    }

    public function storeDesignation(Request $request)
    {
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'disease_id' => ['nullable', 'integer', 'exists:diseases,id'],
            'barangay_id' => ['nullable', 'integer', 'exists:barangays,id'],
            'channel' => ['sometimes', Rule::in(['in_app', 'email', 'sms'])],
        ]);
        $id = DB::table('alert_designations')->insertGetId($data + ['channel' => 'in_app', 'created_at' => now()]);
        AuditLogger::log('alert_designation_added', null, null, $data + ['id' => $id]);

        return response()->json(DB::table('alert_designations')->find($id), 201);
    }

    public function destroyDesignation(int $id)
    {
        DB::table('alert_designations')->where('id', $id)->delete();

        return response()->noContent();
    }
}
