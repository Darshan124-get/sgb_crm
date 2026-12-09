import 'dart:async';
import 'package:flutter/material.dart';
import '../../../../core/services/in_app_call_service.dart';
import '../../../leads/domain/models/lead_model.dart';
import '../../../leads/presentation/widgets/crm_order_conversion_wizard.dart';

class InAppCallScreen extends StatefulWidget {
  const InAppCallScreen({super.key});

  @override
  State<InAppCallScreen> createState() => _InAppCallScreenState();
}

class _InAppCallScreenState extends State<InAppCallScreen> {
  bool _isMuted = false;
  bool _isSpeaker = false;
  bool _showKeypad = false;
  int _elapsedSeconds = 0;
  Timer? _durationTimer;

  @override
  void initState() {
    super.initState();
    InAppCallService.callState.addListener(_onCallStateChanged);
    _syncTimerWithState(InAppCallService.callState.value.status);
  }

  @override
  void dispose() {
    InAppCallService.callState.removeListener(_onCallStateChanged);
    _durationTimer?.cancel();
    super.dispose();
  }

  void _onCallStateChanged() {
    if (!mounted) return;
    final status = InAppCallService.callState.value.status;
    _syncTimerWithState(status);
    if (status == InAppCallStatus.disconnected || status == InAppCallStatus.idle) {
      Future.delayed(const Duration(milliseconds: 500), () {
        if (mounted && Navigator.of(context).canPop()) {
          Navigator.of(context).pop();
        }
      });
    }
    setState(() {});
  }

  void _syncTimerWithState(InAppCallStatus status) {
    if (status == InAppCallStatus.active && _durationTimer == null) {
      _durationTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted) {
          setState(() => _elapsedSeconds++);
        }
      });
    } else if (status != InAppCallStatus.active) {
      _durationTimer?.cancel();
      _durationTimer = null;
    }
  }

  String _formatDuration(int totalSeconds) {
    final mins = (totalSeconds ~/ 60).toString().padLeft(2, '0');
    final secs = (totalSeconds % 60).toString().padLeft(2, '0');
    return '$mins:$secs';
  }

  void _openConvertWizard(InAppCallInfo info) {
    final lead = info.lead ??
        LeadModel(
          id: info.leadId ?? '',
          name: info.callerName.isNotEmpty ? info.callerName : info.phone,
          phone: info.phone,
          city: '',
          state: '',
          time: 'Now',
          status: LeadStatus.contacted,
        );

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CrmOrderConversionWizard(
        lead: lead,
        startAtCustomerStep: true,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<InAppCallInfo>(
      valueListenable: InAppCallService.callState,
      builder: (context, info, _) {
        final isRinging = info.status == InAppCallStatus.ringing;
        final statusLabel = switch (info.status) {
          InAppCallStatus.ringing => 'Incoming Call...',
          InAppCallStatus.dialing => 'Dialing...',
          InAppCallStatus.connecting => 'Connecting...',
          InAppCallStatus.active => _formatDuration(_elapsedSeconds),
          InAppCallStatus.disconnected => 'Call Ended',
          InAppCallStatus.idle => 'Call Ended',
        };

        final displayName = info.callerName.isNotEmpty
            ? info.callerName
            : (info.phone.isNotEmpty ? info.phone : 'Unknown');

        return Scaffold(
          backgroundColor: const Color(0xFF072B22),
          body: SafeArea(
            child: Column(
              children: [
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: const Text(
                    'SGB Connect In-App Call',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const SizedBox(height: 32),
                CircleAvatar(
                  radius: 46,
                  backgroundColor: const Color(0xFF0A5844),
                  child: Text(
                    displayName.isNotEmpty ? displayName[0].toUpperCase() : '?',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 36,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  displayName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                if (info.phone.isNotEmpty && info.phone != displayName) ...[
                  const SizedBox(height: 6),
                  Text(
                    info.phone,
                    style: const TextStyle(
                      color: Colors.white70,
                      fontSize: 16,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                Text(
                  statusLabel,
                  style: const TextStyle(
                    color: Color(0xFF34D399),
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const Spacer(),
                if (_showKeypad && !isRinging) _buildDtmfKeypad(),
                if (isRinging)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 32),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _buildRoundAction(
                          icon: Icons.call_end_rounded,
                          label: 'Decline',
                          bgColor: const Color(0xFFEF4444),
                          onTap: InAppCallService.endCall,
                        ),
                        _buildRoundAction(
                          icon: Icons.call_rounded,
                          label: 'Answer',
                          bgColor: const Color(0xFF22C55E),
                          onTap: InAppCallService.answerCall,
                        ),
                      ],
                    ),
                  )
                else ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _buildControlTile(
                          icon: _isMuted ? Icons.mic_off_rounded : Icons.mic_rounded,
                          label: _isMuted ? 'Unmute' : 'Mute',
                          active: _isMuted,
                          onTap: () {
                            setState(() => _isMuted = !_isMuted);
                            InAppCallService.setMute(_isMuted);
                          },
                        ),
                        _buildControlTile(
                          icon: Icons.dialpad_rounded,
                          label: 'Keypad',
                          active: _showKeypad,
                          onTap: () => setState(() => _showKeypad = !_showKeypad),
                        ),
                        _buildControlTile(
                          icon: _isSpeaker ? Icons.volume_up_rounded : Icons.volume_down_rounded,
                          label: 'Speaker',
                          active: _isSpeaker,
                          onTap: () {
                            setState(() => _isSpeaker = !_isSpeaker);
                            InAppCallService.setSpeaker(_isSpeaker);
                          },
                        ),
                        _buildControlTile(
                          icon: Icons.shopping_cart_checkout_rounded,
                          label: 'Convert',
                          active: info.status == InAppCallStatus.active,
                          activeColor: const Color(0xFFF59E0B),
                          enabled: info.status == InAppCallStatus.active,
                          onTap: info.status == InAppCallStatus.active
                              ? () => _openConvertWizard(info)
                              : null,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 28),
                  _buildRoundAction(
                    icon: Icons.call_end_rounded,
                    label: 'End Call',
                    bgColor: const Color(0xFFEF4444),
                    onTap: InAppCallService.endCall,
                  ),
                  const SizedBox(height: 32),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildDtmfKeypad() {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 48, vertical: 12),
      child: GridView.count(
        shrinkWrap: true,
        crossAxisCount: 3,
        mainAxisSpacing: 10,
        crossAxisSpacing: 16,
        childAspectRatio: 1.5,
        children: keys.map((k) {
          return Material(
            color: Colors.white.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(14),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => InAppCallService.playDtmf(k),
              child: Center(
                child: Text(
                  k,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _buildControlTile({
    required IconData icon,
    required String label,
    required bool active,
    Color activeColor = const Color(0xFF10B981),
    bool enabled = true,
    VoidCallback? onTap,
  }) {
    return GestureDetector(
      onTap: enabled ? onTap : null,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: !enabled
                  ? Colors.white.withValues(alpha: 0.06)
                  : (active ? activeColor : Colors.white.withValues(alpha: 0.14)),
              shape: BoxShape.circle,
            ),
            child: Icon(
              icon,
              color: enabled ? Colors.white : Colors.white38,
              size: 26,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: TextStyle(
              color: enabled ? Colors.white70 : Colors.white38,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRoundAction({
    required IconData icon,
    required String label,
    required Color bgColor,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 68,
            height: 68,
            decoration: BoxDecoration(
              color: bgColor,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: Colors.white, size: 32),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 13,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
