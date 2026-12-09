<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Alerts sent to the signed-in staff member (in-app). */
class MyAlertsController extends Controller
{
    public function index(Request $request)
    {
        return DB::table('alert_recipients as r')->join('alerts as a', 'a.id', '=', 'r.alert_id')
            ->where('r.user_id', $request->user()->id)->orderByDesc('a.id')
            ->paginate(30, ['a.id', 'a.prediction_id', 'a.title', 'a.message', 'a.probability_high', 'a.status', 'a.sent_at', 'r.channel', 'r.read_at']);
    }

    public function read(Request $request, int $alert)
    {
        DB::table('alert_recipients')->where('alert_id', $alert)->where('user_id', $request->user()->id)->update(['read_at' => now()]);

        return response()->noContent();
    }
}
