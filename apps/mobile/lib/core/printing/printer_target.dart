/// A LAN receipt/kitchen printer address.
///
/// Only private IPv4 addresses (RFC 1918) on the raw-printing port are
/// accepted: a tampered setting cannot make the device connect to the
/// internet, to itself (127/8) or to other LAN services (routers, NAS...).
/// Hostnames are refused too (no DNS rebinding).
class PrinterTarget {
  const PrinterTarget._(this.host, this.port);

  static const Set<int> allowedPorts = {9100};
  static final RegExp _ipv4 = RegExp(
    r'^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$',
  );

  final String host;
  final int port;

  static PrinterTarget? tryParse(String host, int port) {
    final candidate = host.trim();
    if (!_ipv4.hasMatch(candidate) || !allowedPorts.contains(port)) return null;
    final octets = candidate.split('.').map(int.parse).toList();
    return isPrivateHostAddress(octets) ? PrinterTarget._(candidate, port) : null;
  }

  @override
  String toString() => '$host:$port';
}

/// RFC 1918 unicast host addresses, excluding the .0 and .255 addresses that
/// are network/broadcast addresses on the usual /24 shop networks.
bool isPrivateHostAddress(List<int> octets) {
  if (octets.length != 4 || octets[3] == 0 || octets[3] == 255) return false;
  final [a, b, ...] = octets;
  return a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168);
}
