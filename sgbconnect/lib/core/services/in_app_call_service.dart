import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../network/api_client.dart';
import '../../features/calls/presentation/pages/in_app_call_screen.dart';
import '../../features/leads/domain/models/lead_model.dart';

enum InAppCallStatus {
  idle,
  ringing,
  dialing,
  connecting,
  active,
  disconnected,
}

class InAppCallInfo {
  final InAppCallStatus status;
  final String phone;
  final String callerName;
  final bool isIncoming;
  final String? leadId;
  final LeadModel? lead;

  const InAppCallInfo({
    this.status = InAppCallStatus.idle,
    this.phone = '',
    this.callerName = '',
    this.isIncoming = false,
    this.leadId,
    this.lead,
  });

  InAppCallInfo copyWith({
    InAppCallStatus? status,
    String? phone,
    String? callerName,
    bool? isIncoming,
    String? leadId,
    LeadModel? lead,
  }) {
    return InAppCallInfo(
      status: status ?? this.status,
      phone: phone ?? this.phone,
      callerName: callerName ?? this.callerName,
      isIncoming: isIncoming ?? this.isIncoming,
      leadId: leadId ?? this.leadId,
      lead: lead ?? this.lead,
    );
  }
}

class InAppCallService {
  static const MethodChannel _channel = MethodChannel('com.sgbconnect/in_call');
  static final ValueNotifier<InAppCallInfo> callState =
      ValueNotifier<InAppCallInfo>(const InAppCallInfo());

  static GlobalKey<NavigatorState>? _navigatorKey;
  static bool _isCallScreenOpen = false;
  static LeadModel? _pendingLeadContext;
  static DateTime? _autoAnswerUntil;
  static DateTime? _callActiveAt;
  static bool _wasAutoAnsweredOutbound = false;

  static void markOutboundCallInitiated() {
    _autoAnswerUntil = DateTime.now().add(const Duration(seconds: 30));
  }

  static void startOutboundCallUi({
    String? leadId,
    required String phone,
    String? callerName,
  }) {
    markOutboundCallInitiated();
    callState.value = InAppCallInfo(
      status: InAppCallStatus.dialing,
      phone: phone.trim(),
      callerName: (callerName ?? '').trim(),
      isIncoming: false,
      leadId: leadId,
      lead: _pendingLeadContext,
    );
    _openCallScreenIfNeeded();
  }

  static void init(GlobalKey<NavigatorState> navigatorKey) {
    _navigatorKey = navigatorKey;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onCallStateChanged') {
        final args = Map<String, dynamic>.from(call.arguments as Map? ?? {});
        _handleNativeCallState(args);
      } else if (call.method == 'openCallScreen') {
        _openCallScreenIfNeeded();
      }
    });
  }

  static void setPendingLeadContext({LeadModel? lead}) {
    _pendingLeadContext = lead;
  }

  static void _handleNativeCallState(Map<String, dynamic> args) {
    final prev = callState.value;
    final stateStr = (args['state'] ?? 'idle').toString().toLowerCase();
    final phone = (args['phone'] ?? '').toString();
    final callerName = (args['callerName'] ?? '').toString();
    final isIncoming = args.containsKey('isIncoming')
        ? (args['isIncoming'] == true)
        : prev.isIncoming;

    final status = switch (stateStr) {
      'ringing' => InAppCallStatus.ringing,
      'dialing' => InAppCallStatus.dialing,
      'connecting' => InAppCallStatus.connecting,
      'active' => InAppCallStatus.active,
      'disconnected' || 'disconnecting' => InAppCallStatus.disconnected,
      _ => InAppCallStatus.idle,
    };

    final lead = _pendingLeadContext;
    final preserveResolvedIncoming =
        !_wasAutoAnsweredOutbound &&
        prev.isIncoming &&
        prev.phone.isNotEmpty &&
        (status == InAppCallStatus.connecting || status == InAppCallStatus.active);
    callState.value = InAppCallInfo(
      status: status,
      phone: preserveResolvedIncoming
          ? prev.phone
          : (phone.isNotEmpty ? phone : (lead?.phone ?? callState.value.phone)),
      callerName: preserveResolvedIncoming
          ? prev.callerName
          : (callerName.isNotEmpty
              ? callerName
              : (lead?.name ?? callState.value.callerName)),
      isIncoming: isIncoming,
      leadId: preserveResolvedIncoming
          ? prev.leadId
          : (lead?.id ?? callState.value.leadId),
      lead: lead ?? callState.value.lead,
    );

    if (status == InAppCallStatus.ringing &&
        _autoAnswerUntil != null &&
        DateTime.now().isBefore(_autoAnswerUntil!)) {
      _autoAnswerUntil = null;
      _wasAutoAnsweredOutbound = true;
      answerCall();
    }

    if (status == InAppCallStatus.ringing &&
        isIncoming &&
        !_wasAutoAnsweredOutbound &&
        phone.isNotEmpty) {
      _resolveIncomingCallerFromBackend(phone);
    }

    if (status == InAppCallStatus.active && _callActiveAt == null) {
      _callActiveAt = DateTime.now();
    }

    if (status == InAppCallStatus.ringing ||
        status == InAppCallStatus.dialing ||
        status == InAppCallStatus.connecting ||
        status == InAppCallStatus.active) {
      _openCallScreenIfNeeded();
    } else if (status == InAppCallStatus.disconnected) {
      final durationSec = _callActiveAt != null
          ? DateTime.now().difference(_callActiveAt!).inSeconds
          : 0;
      final wasConnected = _callActiveAt != null;
      if (prev.isIncoming && !_wasAutoAnsweredOutbound && prev.phone.isNotEmpty) {
        _recordInboundCall(
          phone: prev.phone,
          connected: wasConnected,
          durationSeconds: durationSec,
        );
      }
      _pendingLeadContext = null;
      _autoAnswerUntil = null;
      _callActiveAt = null;
      _wasAutoAnsweredOutbound = false;
    }
  }

  static Future<void> _recordInboundCall({
    required String phone,
    required bool connected,
    required int durationSeconds,
  }) async {
    try {
      await ApiClient.post(
        '/telephony/inbound-record',
        body: {
          'phone': phone,
          'status': connected ? 'connected' : 'missed',
          'duration_seconds': durationSeconds,
          'talk_time_seconds': durationSeconds,
        },
      );
    } catch (_) {}
  }

  static void _openCallScreenIfNeeded() {
    if (_isCallScreenOpen) return;
    final nav = _navigatorKey?.currentState;
    if (nav == null) return;
    _isCallScreenOpen = true;
    nav.push(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const InAppCallScreen(),
      ),
    ).then((_) {
      _isCallScreenOpen = false;
    });
  }

  static Future<bool> isDefaultDialer() async {
    try {
      return await _channel.invokeMethod<bool>('isDefaultDialer') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<void> requestDefaultDialerRole() async {
    try {
      await _channel.invokeMethod('requestDefaultDialerRole');
    } catch (_) {}
  }

  static Future<bool> hasCallPermissions() async {
    try {
      return await _channel.invokeMethod<bool>('hasCallPermissions') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<void> requestCallPermissions() async {
    try {
      await _channel.invokeMethod('requestCallPermissions');
    } catch (_) {}
  }

  static Future<void> _resolveIncomingCallerFromBackend(String didPhone) async {
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        final res = await ApiClient.get(
          '/telephony/active-incoming?did=${Uri.encodeComponent(didPhone)}',
        );
        final raw = res.data;
        final data = (raw is Map && raw['data'] is Map) ? raw['data'] : raw;
        if (data is Map) {
          final realPhone = (data['customer_phone'] ?? '').toString();
          final realName = (data['customer_name'] ?? '').toString();
          final leadIdStr = (data['lead_id'] ?? '').toString();
          if (realPhone.isNotEmpty) {
            final cur = callState.value;
            callState.value = InAppCallInfo(
              status: cur.status,
              phone: realPhone,
              callerName: realName.isNotEmpty ? realName : cur.callerName,
              isIncoming: cur.isIncoming,
              leadId: leadIdStr.isNotEmpty ? leadIdStr : cur.leadId,
              lead: cur.lead,
            );
            return;
          }
        }
      } catch (_) {}
      if (attempt < 2) {
        await Future.delayed(const Duration(milliseconds: 800));
      }
    }
  }

  static Future<void> ensurePermissionsAndDefaultDialer() async {
    final hasPerms = await hasCallPermissions();
    if (!hasPerms) {
      await requestCallPermissions();
    }
    final isDefault = await isDefaultDialer();
    if (!isDefault) {
      await requestDefaultDialerRole();
    }
  }

  static Future<void> answerCall() async {
    try {
      await _channel.invokeMethod('answerCall');
    } catch (_) {}
  }

  static Future<void> endCall() async {
    try {
      await _channel.invokeMethod('endCall');
    } catch (_) {
    } finally {
      callState.value = const InAppCallInfo(status: InAppCallStatus.disconnected);
    }
  }

  static Future<void> setMute(bool muted) async {
    try {
      await _channel.invokeMethod('setMute', {'muted': muted});
    } catch (_) {}
  }

  static Future<void> setSpeaker(bool enabled) async {
    try {
      await _channel.invokeMethod('setSpeaker', {'enabled': enabled});
    } catch (_) {}
  }

  static Future<void> playDtmf(String digit) async {
    try {
      await _channel.invokeMethod('playDtmf', {'digit': digit});
    } catch (_) {}
  }
}
