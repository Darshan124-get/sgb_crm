import 'package:shared_preferences/shared_preferences.dart';

/// Centralized API configuration for SGB Connect mobile app.
/// Production backend hosted on Hostinger.
class ApiConfig {
  static const String keyCustomBaseUrl = 'custom_backend_base_url';

  /// Local development host (active network IP)
  static const String localUrl = 'http://10.201.156.13:5000/api';
  static const String altLocalUrl = 'http://192.168.137.1:5000/api';
  static const String hotspotUrl = 'http://192.168.137.1:5000/api';

  /// Production host
  static const String productionUrl = 'https://paleturquoise-elk-361855.hostingersite.com/api';

  /// Default local backend URL
  static String get defaultBaseUrl => localUrl;

  /// Candidate hosts prioritizing local backend
  static List<String> get candidateHosts => const [
        localUrl,
        altLocalUrl,
        'http://10.0.2.2:5000/api',
        hotspotUrl,
        productionUrl,
      ];

  static String _activeBaseUrl = localUrl;

  static String get baseUrl {
    if (_activeBaseUrl.isNotEmpty) return _activeBaseUrl;
    return defaultBaseUrl;
  }

  static Future<void> init() async {
    _activeBaseUrl = defaultBaseUrl;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(keyCustomBaseUrl);
    } catch (_) {}
  }

  static Future<void> setBaseUrl(String url) async {
    _activeBaseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (!_activeBaseUrl.endsWith('/api') && !_activeBaseUrl.contains('/api/')) {
      _activeBaseUrl = '$_activeBaseUrl/api';
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(keyCustomBaseUrl, _activeBaseUrl);
    } catch (_) {}
  }

  static Future<void> resetToDefault() async {
    _activeBaseUrl = defaultBaseUrl;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(keyCustomBaseUrl);
    } catch (_) {}
  }
}
