import 'package:flutter_test/flutter_test.dart';
import 'package:currencyai_flutter/core/services/voice_command_parser.dart';

void main() {
  group('VoiceCommand.parse', () {
    test('routes scan, history, settings, and support commands', () {
      expect(VoiceCommand.parse('Open scan currency').route, '/scan');
      expect(VoiceCommand.parse('please open history').route, '/history');
      expect(VoiceCommand.parse('Open settings').route, '/settings');
      expect(VoiceCommand.parse('help and support').route, '/support');
    });

    test('recognizes camera controls', () {
      expect(VoiceCommand.parse('capture note').action, 'capture');
      expect(VoiceCommand.parse('flash on').action, 'flash_on');
      expect(VoiceCommand.parse('start countdown').action, 'countdown');
    });

    test('handles polite spoken navigation and camera phrases', () {
      expect(VoiceCommand.parse('please take me to scanner').route, '/scan');
      expect(
        VoiceCommand.parse('could you open customer care').route,
        '/support',
      );
      expect(VoiceCommand.parse('please take a picture').action, 'capture');
    });

    test('does not execute explicitly negated commands', () {
      expect(VoiceCommand.parse("don't open history").action, 'unknown');
      expect(VoiceCommand.parse('do not scan currency').action, 'unknown');
    });

    test('recognizes Bengali and Hindi navigation and capture commands', () {
      expect(VoiceCommand.parse('মুদ্রা স্ক্যান').route, '/scan');
      expect(VoiceCommand.parse('इतिहास खोलें').route, '/history');
      expect(VoiceCommand.parse('फ्लैश चालू').action, 'flash_on');
      expect(VoiceCommand.parse('ছবি তুলুন').action, 'capture');
    });

    test('does not guess an unsupported command', () {
      expect(VoiceCommand.parse('show my balance').action, 'unknown');
    });
  });
}
