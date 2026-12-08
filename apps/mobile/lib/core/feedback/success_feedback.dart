import 'dart:async';

import 'package:flutter/services.dart';

void successFeedback() {
  unawaited(HapticFeedback.lightImpact().catchError((Object _) {}));
}
